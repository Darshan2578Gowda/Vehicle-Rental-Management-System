import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildVehicleQrUrl,
  calculateCancellationRefund,
  calculateDlValidityDate,
  calculateManualPenalty,
  calculateMaxLoyaltyRedemption,
  calculateVehicleIssueRefund,
  computeDashboardFinance,
  createDefaultConditionChecklist,
  detectSuspiciousBookings,
  evaluateMileageAlert,
  generateAutomatedReminders,
  getSecurityDeposit,
  parsePickupQuery,
  scoreConditionChecklist,
  verifyIndianDrivingLicense,
} from './operations.ts';
import { RentalFleetManager } from './RentalFleetManager.ts';
import { createSeedFleet } from './seedData.ts';
import { DomainValidationError } from './vehicles.ts';

const TODAY = '2026-12-11';

describe('FleetLedger v4 seed invariants & OOP hierarchy', () => {
  it('seeds exactly 200 distinct vehicles with unique valid Indian plates and local photos', () => {
    const payload = createSeedFleet(TODAY);
    assert.equal(payload.vehicles.length, 200);
    const plates = new Set(payload.vehicles.map((v) => v.plateNumber));
    const ids = new Set(payload.vehicles.map((v) => v.id));
    assert.equal(plates.size, 200);
    assert.equal(ids.size, 200);
    for (const v of payload.vehicles) {
      assert.ok(v.imageUrl.startsWith('/src/assets/images/'), `Missing local image on ${v.id}`);
      const diskPath = path.resolve(process.cwd(), v.imageUrl.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Image file missing on disk for ${v.id}: ${v.imageUrl}`);
      assert.ok(v.dailyRate >= 400 && v.dailyRate <= 70_000, `Out-of-range INR rate on ${v.id}`);
    }
    // Hydrates cleanly through polymorphic factory
    const manager = RentalFleetManager.createSeeded(TODAY);
    assert.equal(manager.listVehicles().length, 200);
  });

  it('guards odometer rollback and updates live speed overspeed state', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const car = manager.getVehicle('veh-bas-01');
    const initial = car.odometerKm;
    assert.throws(() => manager.updateVehicleOdometer(car.id, initial - 10), DomainValidationError);

    manager.updateVehicleOdometer(car.id, initial + 250);
    assert.equal(manager.getVehicle(car.id).odometerKm, initial + 250);

    const speedResult = manager.updateVehicleSpeed(car.id, 95, 80, TODAY);
    assert.equal(speedResult.vehicle.isOverspeeding, true);
    assert.equal(speedResult.vehicle.maxRecordedSpeedKmh >= 95, true);
    assert.ok(speedResult.penaltyRecord, 'Overspeeding must produce a penalty record');
    assert.equal(speedResult.penaltyRecord.totalAmount, 1750);
    assert.ok(speedResult.penaltyRecord.driverMessage.includes('₹1,750'));
    assert.ok(speedResult.penaltyRecord.ownerMessage.includes(car.plateNumber));
  });

  it('round-trips version 4 payload safely through serialize/deserialize', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const restored = RentalFleetManager.deserialize(manager.serialize(), TODAY);
    assert.equal(restored.listVehicles().length, 200);
    assert.equal(restored.listTransports().length, 4);
    assert.equal(restored.listLoyaltyAccounts().length, 7);
    assert.equal(restored.listLostFound().length, 3);
  });
});

describe('Indian DL verification, loyalty points, cancellation & waitlist', () => {
  it('validates official Indian MoRTH driving licence format and minimum driver age', () => {
    const ok = verifyIndianDrivingLicense('KA01 2019 0044218', '1996-05-10', 'sports', 2026);
    assert.equal(ok.valid, true);
    assert.equal(ok.stateName, 'Karnataka');

    const tooYoungSports = verifyIndianDrivingLicense('KA01 2025 0044218', '2007-02-01', 'sports', 2026);
    assert.equal(tooYoungSports.valid, false);

    const badFormat = verifyIndianDrivingLicense('INVALID-123', '1995-01-01', 'basic', 2026);
    assert.equal(badFormat.valid, false);

    const badState = verifyIndianDrivingLicense('ZZ01 2019 0044218', '1995-01-01', 'basic', 2026);
    assert.equal(badState.valid, false);
  });

  it('redeems loyalty points up to 15% cap on checkout and earns new points on return', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const before = manager.findLoyaltyByPhone('+91 98201 34112')!;
    const quote = manager.previewQuote('veh-sed-03', '2026-12-12', '2026-12-15', true);
    const cap = calculateMaxLoyaltyRedemption(quote.baseCharge, before.pointsBalance);
    assert.ok(cap > 0);

    const ag = manager.rentVehicle({
      vehicleId: 'veh-sed-03',
      customerName: 'Rohan Malhotra',
      customerPhone: '9820134112',
      licenseNumber: 'MH01 2016 0011234',
      customerDob: '1990-08-12',
      customerEmail: 'rohan.malhotra@example.in',
      startDate: '2026-12-12',
      dueDate: '2026-12-15',
      includeInsurance: true,
      redeemLoyaltyPoints: 99999, // clamped to 15% cap
    });
    assert.equal(ag.loyaltyDiscountAmount, cap);
    assert.equal(manager.findLoyaltyByPhone('+91 98201 34112')!.pointsBalance, before.pointsBalance - cap);

    const res = manager.returnVehicle(ag.id, '2026-12-15', ag.startOdometerKm + 400);
    assert.ok(res.pointsEarned > 0);
    assert.equal(
      manager.findLoyaltyByPhone('+91 98201 34112')!.pointsBalance,
      before.pointsBalance - cap + res.pointsEarned,
    );
  });

  it('calculates 4-tier cancellation refund slabs and notifies waitlisted customers on cancel', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const activeThar = manager.findActiveAgreementForVehicle('veh-suv-17')!;
    const free = calculateCancellationRefund(
      { ...activeThar, startDate: '2026-12-15', dueDate: '2026-12-18', quotedTotal: 10000 },
      '2026-12-11',
      72,
    );
    assert.equal(free.feePercent, 0);
    assert.equal(free.refundAmount, 10000);

    const slab10 = calculateCancellationRefund(
      { ...activeThar, startDate: '2026-12-12', dueDate: '2026-12-15', quotedTotal: 10000 },
      '2026-12-11',
      30,
    );
    assert.equal(slab10.cancellationFee, 1000);
    assert.equal(slab10.refundAmount, 9000);

    const slab25 = calculateCancellationRefund(
      { ...activeThar, startDate: '2026-12-11', dueDate: '2026-12-14', quotedTotal: 10000 },
      '2026-12-11',
      6,
    );
    assert.equal(slab25.cancellationFee, 2500);

    const cancelled = manager.cancelRental(activeThar.id, TODAY, 'Customer requested early exit');
    assert.equal(cancelled.agreement.status, 'cancelled');
    assert.equal(manager.getVehicle('veh-suv-17').status, 'available');
    assert.ok(cancelled.waitlistNotified >= 1);
  });
});

describe('Mileage alert, condition scoring, transport, reminders, fraud & QR', () => {
  it('flags approaching and exceeded mileage alerts accurately', () => {
    const approaching = evaluateMileageAlert(440, 2, 250, 10);
    assert.equal(approaching.status, 'approaching');
    const exceeded = evaluateMileageAlert(560, 2, 250, 10);
    assert.equal(exceeded.status, 'exceeded');
    assert.equal(exceeded.excessKm, 60);
    assert.equal(exceeded.extraCharge, 600);
  });

  it('scores condition checklists and relocates hub when statewide transport is delivered', () => {
    const items = createDefaultConditionChecklist();
    assert.equal(scoreConditionChecklist(items), 'Excellent');
    items[0].status = 'attention';
    assert.equal(scoreConditionChecklist(items), 'Good');
    items[1].status = 'fault';
    assert.equal(scoreConditionChecklist(items), 'Needs Service');

    const manager = RentalFleetManager.createSeeded(TODAY);
    const targetHub = 'Vidyanagar Hub, Hubballi';
    const order = manager.createTransportOrder({
      vehicleId: 'veh-bas-02',
      toHub: targetHub,
      carrierType: 'Flatbed Carrier',
      driverName: 'Kiran Gowda',
      driverPhone: '9845011223',
      scheduledDate: TODAY,
    });
    manager.advanceTransportOrder(order.id, 'delivered');
    assert.equal(manager.getVehicle('veh-bas-02').location, targetHub);
  });

  it('generates overdue reminders with escalation and flags suspicious booking patterns', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const reminders = generateAutomatedReminders(
      manager.listVehicles(),
      manager.listAgreements(),
      TODAY,
      manager.getReminderLogs(),
    );
    const overdueRem = reminders.find((r) => r.kind === 'overdue');
    assert.ok(overdueRem && overdueRem.agreementId);
    const escalated = manager.escalateRentalPrice(overdueRem.agreementId, 15, 'Overdue escalation', overdueRem.id, TODAY);
    assert.equal(escalated.agreement.rentEscalationPercent, 15);
    assert.ok((escalated.agreement.rentEscalationSurcharge ?? 0) > 0);
    assert.ok(escalated.penaltyRecord.ownerMessage.includes(escalated.agreement.id));

    const fraud = detectSuspiciousBookings(
      manager.listAgreements(),
      manager.listFailedAttempts(),
      manager.listLoyaltyAccounts(),
      manager.getFraudDecisions(),
    );
    assert.ok(fraud.some((f) => f.rule === 'Repeated failed payments'));
    assert.ok(fraud.some((f) => f.rule === 'High-value new renter'));
  });

  it('encodes and safely parses QR pickup URLs and computes dashboard finance', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const hero = manager.getVehicle('veh-spt-01');
    const url = buildVehicleQrUrl(hero, 'http://localhost:3000');
    const parsed = parsePickupQuery(new URL(url).search);
    assert.deepEqual(parsed, { vehicleId: hero.id, code: hero.qrCodeToken });
    assert.equal(parsePickupQuery('?pickup=<script>alert(1)</script>'), null);

    const finance = computeDashboardFinance(
      manager.listVehicles(),
      manager.listAgreements(),
      manager.listTransports(),
      TODAY,
    );
    assert.equal(finance.expenseBars.length, 10);
    assert.equal(finance.profitSeries.length, 10);
    assert.ok(finance.totalIncome > 0);
    assert.ok(finance.fleetAverageSpeedKmh > 0);
    assert.ok(finance.overspeedCount >= 1);
  });
});

describe('Dual penalty notices, DL issuance registry & standardized issue refunds', () => {
  it('calculates manual penalties with deposit deduction split and builds driver + owner messages', () => {
    const damage = calculateManualPenalty('damage_minor', 2);
    // 2 * 2500 + 500 = 5500; +18% GST (990) = 6490
    assert.equal(damage.baseAmount, 5000);
    assert.equal(damage.extraFee, 500);
    assert.equal(damage.gstAmount, 990);
    assert.equal(damage.totalAmount, 6490);

    const manager = RentalFleetManager.createSeeded(TODAY);
    const vernaAg = manager.findActiveAgreementForVehicle('veh-sed-04')!;
    const pen = manager.issuePenalty({
      vehicleId: 'veh-sed-04',
      agreementId: vernaAg.id,
      category: 'damage_minor',
      units: 2,
      notes: 'Rear bumper scrape near Mysuru toll',
      today: TODAY,
    });
    assert.equal(pen.securityDepositHeld, getSecurityDeposit('sedan'));
    assert.equal(pen.depositDeducted, 5000);
    assert.equal(pen.balancePayable, 1490);
    assert.ok(pen.driverMessage.includes(vernaAg.customerName));
    assert.ok(pen.ownerMessage.includes(vernaAg.vehiclePlate));

    // Late return also emits an itemized penalty notice automatically
    const tharAg = manager.findActiveAgreementForVehicle('veh-suv-17')!;
    const returned = manager.returnVehicle(tharAg.id, TODAY, tharAg.startOdometerKm + 400);
    assert.ok(returned.penaltyRecord);
    assert.ok(returned.penaltyRecord.totalAmount > 0);
  });

  it('issues official Indian smart-card DLs, enforces min age, and blocks suspended DLs at checkout', () => {
    assert.equal(calculateDlValidityDate('2000-05-10', '2026-12-11'), '2040-12-11');
    assert.equal(calculateDlValidityDate('1985-05-10', '2026-12-11'), '2036-12-11');

    const manager = RentalFleetManager.createSeeded(TODAY);
    assert.throws(
      () =>
        manager.issueDrivingLicense(
          {
            holderName: 'Young Driver',
            phone: '9845099887',
            email: 'young@example.in',
            dob: '2007-05-01',
            stateCode: 'KA',
            rtoNumber: '01',
            address: 'Bengaluru, Karnataka',
            bloodGroup: 'O+',
            vehicleClasses: ['SPORTS-ELIG'],
          },
          TODAY,
        ),
      DomainValidationError,
    );

    const issued = manager.issueDrivingLicense(
      {
        holderName: 'Nandini Rao',
        phone: '9845099881',
        email: 'nandini.rao@example.in',
        dob: '1996-04-14',
        stateCode: 'KA',
        rtoNumber: '05',
        address: 'Jayanagar 4th Block, Bengaluru',
        bloodGroup: 'AB+',
        vehicleClasses: ['MCWG', 'LMV'],
      },
      TODAY,
    );
    assert.match(issued.dlNumber, /^KA05 2026\d{7}$/);

    // Suspend and confirm checkout rejects even with override
    manager.toggleIssuedLicenseStatus(issued.dlNumber, 'suspended');
    assert.throws(
      () =>
        manager.rentVehicle({
          vehicleId: 'veh-bas-01',
          customerName: 'Nandini Rao',
          customerPhone: '9845099881',
          licenseNumber: issued.dlNumber,
          customerDob: '1996-04-14',
          customerEmail: 'nandini.rao@example.in',
          startDate: '2026-12-12',
          dueDate: '2026-12-14',
          includeInsurance: false,
          dlVerifiedOverride: true,
        }),
      DomainValidationError,
    );
  });

  it('computes standardized vehicle issue refunds and moves defective vehicle to maintenance', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const ag = manager.findActiveAgreementForVehicle('veh-bas-14')!;
    const acQuote = calculateVehicleIssueRefund(ag, 'ac_cooling_failure', 1);
    assert.ok(acQuote.rebateAmount > 0);

    const breakdownQuote = calculateVehicleIssueRefund(ag, 'no_start_breakdown', ag.plannedDays, 0, true);
    assert.equal(breakdownQuote.inconvenienceCredit, 1000);
    assert.equal(breakdownQuote.depositRefundAmount, getSecurityDeposit('basic'));

    const driverFault = calculateVehicleIssueRefund(ag, 'customer_caused', 1);
    assert.equal(driverFault.totalRefundableInr, 0);

    const claim = manager.fileIssueRefund(
      {
        agreementId: ag.id,
        issueType: 'safety_defect',
        affectedDays: ag.plannedDays,
        includeDepositRelease: true,
        moveToMaintenance: true,
        awardGoodwillPoints: 300,
        notes: 'Brake pedal spongy after pickup.',
      },
      TODAY,
    );
    assert.equal(claim.status, 'approved');
    assert.equal(claim.inconvenienceCredit, 750);
    assert.equal(manager.getVehicle('veh-bas-14').status, 'maintenance');
  });

  it('upgrades cached v4 seed image URLs when photoRevision is outdated while preserving data URLs', () => {
    const seed = createSeedFleet(TODAY);
    const oldPayload = {
      ...seed,
      photoRevision: 1,
      vehicles: seed.vehicles.map((v) =>
        v.id === 'veh-bas-01'
          ? { ...v, imageUrl: '/src/assets/images/basic_compact_hatch_white_1797003076941.jpg' }
          : v.id === 'veh-bas-02'
            ? { ...v, imageUrl: 'data:image/png;base64,iVBORw0KGgo=' }
            : v,
      ),
    };
    const restored = RentalFleetManager.deserialize(JSON.stringify(oldPayload), TODAY);
    assert.ok(restored.getVehicle('veh-bas-01').imageUrl.includes('indian_compact_hatch_silver'));
    assert.equal(restored.getVehicle('veh-bas-02').imageUrl, 'data:image/png;base64,iVBORw0KGgo=');
  });

  it('strictly aligns every seeded vehicle make and model with its verified studio photograph', () => {
    const PHOTO_RULES: [string, RegExp][] = [
      ['sports_m4_coupe_1796996841414.jpg', /Lamborghini Huracán/i],
      ['sports_porsche_coupe_1796996841669.jpg', /Porsche 911/i],
      ['hero_dark_coupe_gt_1797003075086.jpg', /Aston Martin DB11/i],
      ['pickup_hilux_truck_1796998312242.jpg', /Toyota Hilux/i],
      ['pickup_vcross_truck_1796998312983.jpg', /Isuzu D-Max/i],
      ['indian_commercial_pickup_white_1797006238371.jpg', /Mahindra Bolero Pik-Up/i],
      ['bike_commuter_black_1797003079213.jpg', /Bajaj Pulsar/i],
      ['bike_sport_duke_1796998315414.jpg', /Triumph Street Triple 765/i],
      ['fleet_motorcycle_1796995856183.jpg', /Kawasaki Z650/i],
      ['indian_adv_motorcycle_sand_1797006241108.jpg', /Royal Enfield Himalayan/i],
      ['indian_enfield_moto_1796996840536.jpg', /Royal Enfield Interceptor 650/i],
      ['indian_ev_scooter_teal_1797006239167.jpg', /Ather 450/i],
      ['scooter_commuter_grey_1797003079805.jpg', /Ola (?:Electric )?S1/i],
      ['indian_thar_suv_1796996837184.jpg', /Mahindra Thar Roxx/i],
      ['indian_xuv_suv_1796996838788.jpg', /Mahindra XUV700/i],
      ['mpv_family_silver_1797003076569.jpg', /Mahindra XUV700/i],
      ['indian_midsize_suv_white_1797006239772.jpg', /Hyundai Santa Fe/i],
      ['suv_compact_bronze_1797003076918.jpg', /Maruti Suzuki Brezza/i],
      ['fleet_suv_1796995854545.jpg', /Kia Sorento/i],
      ['basic_swift_hatch_1796998315209.jpg', /Maruti Suzuki Swift/i],
      ['indian_compact_hatch_silver_1797006236275.jpg', /Maruti Suzuki Swift/i],
      ['basic_baleno_hatch_1796998314877.jpg', /Maruti Suzuki Baleno/i],
      ['basic_compact_hatch_white_1797003076941.jpg', /Maruti Suzuki Wagon R/i],
      ['indian_compact_sedan_white_1797006237991.jpg', /Maruti Suzuki Dzire/i],
      ['fleet_sedan_1796995856060.jpg', /Mercedes-Benz E-Class/i],
      ['sedan_luxury_dark_1796998316127.jpg', /BMW 3[23]0L/i],
      ['indian_nexon_ev_1796996841518.jpg', /Tata Nexon\.ev/i],
      ['fleet_ev_1796995855500.jpg', /Polestar 4/i],
      ['new_hatch_tiago_red_1797142357492.jpg', /Tata Tiago/i],
      ['new_sedan_honda_city_1797142359289.jpg', /Honda City/i],
      ['new_suv_fortuner_white_1797142360184.jpg', /Toyota Fortuner/i],
      ['new_sports_mclaren_orange_1797142359059.jpg', /McLaren 7(?:20|50|65)/i],
      ['new_bike_r15_blue_1797142359770.jpg', /Yamaha YZF-R15/i],
      ['new_pickup_ranger_blue_1797142359992.jpg', /Ford Ranger/i],
      ['fleet_van_1796995856046.jpg', /Mercedes-Benz Sprinter/i],
    ];
    const seed = createSeedFleet(TODAY);
    assert.equal(seed.vehicles.length, 200);
    for (const v of seed.vehicles) {
      const rule = PHOTO_RULES.find(([file]) => v.imageUrl.endsWith(file));
      assert.ok(rule, `Unexpected image file on ${v.id}: ${v.imageUrl}`);
      const fullName = `${v.make} ${v.model}`;
      assert.match(fullName, rule[1], `Mismatch on ${v.id}: ${fullName} -> ${v.imageUrl}`);
    }
  });

  it('ensures the 100 new expansion vehicles use distinct model families and unseen images from the original 100', () => {
    const seed = createSeedFleet(TODAY);
    const isExpansionId = (id: string): boolean => {
      const m = /^veh-(bas|sed|suv|spt|bik|pku|van)-(\d+)$/.exec(id);
      if (!m) return false;
      const num = Number(m[2]);
      switch (m[1]) {
        case 'bas':
          return num >= 23;
        case 'sed':
          return num >= 15;
        case 'suv':
          return num >= 21;
        case 'spt':
          return num >= 11;
        case 'bik':
          return num >= 19;
        case 'pku':
          return num >= 13;
        case 'van':
          return num >= 1;
        default:
          return false;
      }
    };
    const original = seed.vehicles.filter((v) => !isExpansionId(v.id));
    const expansion = seed.vehicles.filter((v) => isExpansionId(v.id));
    assert.equal(original.length, 100);
    assert.equal(expansion.length, 100);

    const originalImages = new Set(original.map((v) => v.imageUrl));
    const originalModels = new Set(original.map((v) => `${v.make} ${v.model}`.toLowerCase()));
    for (const v of expansion) {
      assert.equal(originalImages.has(v.imageUrl), false, `Reused image on new vehicle ${v.id}`);
      assert.equal(
        originalModels.has(`${v.make} ${v.model}`.toLowerCase()),
        false,
        `Reused model on new vehicle ${v.id}`,
      );
    }
  });

  it('migrates photoRevision 2/3 cached 100-vehicle fleets to 200 vehicles while retaining custom images', () => {
    const seed = createSeedFleet(TODAY);
    const original100 = seed.vehicles.slice(0, 100);
    const legacy = {
      ...seed,
      photoRevision: 3,
      vehicles: original100.map((v) =>
        v.id === 'veh-spt-05'
          ? { ...v, make: 'BMW', model: 'M4 Competition' }
          : v.id === 'veh-bas-03'
            ? { ...v, imageUrl: 'data:image/jpeg;base64,/9j/4AAQ=' }
            : v,
      ),
    };
    const restored = RentalFleetManager.deserialize(JSON.stringify(legacy), TODAY);
    assert.equal(restored.listVehicles().length, 200);
    assert.equal(restored.getVehicle('veh-spt-05').make, 'Lamborghini');
    assert.equal(restored.getVehicle('veh-bas-03').imageUrl, 'data:image/jpeg;base64,/9j/4AAQ=');
    assert.equal(restored.getVehicle('veh-van-10').make, 'Mercedes-Benz');
  });

  it('validates owner offline walk-in KYC and settles refundable security deposit after return', () => {
    const manager = RentalFleetManager.createSeeded(TODAY);
    const target = manager.listVehicles({ status: 'available' })[0];
    const dueObj = new Date(`${TODAY}T00:00:00Z`);
    dueObj.setUTCDate(dueObj.getUTCDate() + 3);
    const dueDate = dueObj.toISOString().slice(0, 10);

    // Missing residential address & last-4 ID rejected for owner offline registration
    assert.throws(
      () =>
        manager.rentVehicle({
          vehicleId: target.id,
          customerName: 'Kiran Deshpande',
          customerPhone: '9845123456',
          licenseNumber: 'KA01 2019 0044218',
          customerDob: '1993-04-12',
          customerEmail: 'kiran.d@example.in',
          startDate: TODAY,
          dueDate,
          includeInsurance: false,
          bookingChannel: 'offline_onspot',
          createdByRole: 'owner',
        }),
      DomainValidationError,
    );

    const ag = manager.rentVehicle({
      vehicleId: target.id,
      customerName: 'Kiran Deshpande',
      customerPhone: '9845123456',
      licenseNumber: 'KA01 2019 0044218',
      customerDob: '1993-04-12',
      customerEmail: 'kiran.d@example.in',
      startDate: TODAY,
      dueDate,
      includeInsurance: false,
      bookingChannel: 'offline_onspot',
      createdByRole: 'owner',
      customerAddress: '#18, 80 Feet Road, Koramangala, Bengaluru',
      idProofType: 'aadhaar',
      idProofLast4: '4821',
      emergencyContactName: 'Meera Deshpande',
      emergencyContactPhone: '9845198765',
      paymentMode: 'cash',
      advancePaid: 500,
      registeredByStaff: 'Aditya Kulkarni',
    });
    assert.equal(ag.bookingChannel, 'offline_onspot');
    assert.ok(ag.registrationSlipNo?.startsWith('OFF-'));
    assert.equal(ag.idProofLast4, '4821');
    assert.equal(ag.depositSettlementStatus, 'held');

    // Cannot release deposit while trip is still active
    assert.throws(() => manager.releaseSecurityDeposit(ag.id, undefined, TODAY), DomainValidationError);

    const returned = manager.returnVehicle(ag.id, dueDate, target.odometerKm + 120);
    assert.equal(returned.agreement.depositSettlementStatus, 'held');

    const released = manager.releaseSecurityDeposit(ag.id, undefined, dueDate);
    assert.equal(released.depositSettlementStatus, 'released');
    assert.ok(released.depositRefundRef?.startsWith('DEP-'));

    // Cannot release the same deposit twice
    assert.throws(() => manager.releaseSecurityDeposit(ag.id, undefined, dueDate), DomainValidationError);
  });
});
