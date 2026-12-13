import { useMemo, useState } from 'react';
import { formatCurrency, formatCurrencyExact } from '../domain/dates';
import { getReferenceVehicles } from '../domain/vehicles';

export function CalculatorView() {
  const [days, setDays] = useState(4);
  const [lateDays, setLateDays] = useState(1);
  const [distanceKm, setDistanceKm] = useState(950);
  const [includeInsurance, setIncludeInsurance] = useState(true);

  const referenceVehicles = useMemo(() => getReferenceVehicles(), []);

  const rows = useMemo(
    () =>
      referenceVehicles.map((vehicle) => {
        const quote = vehicle.calculateRentalQuote(days, includeInsurance);
        const late = vehicle.calculateLatePenalty(lateDays);
        const distance = vehicle.calculateDistanceFee(distanceKm, days + lateDays);
        const grandTotal = quote.totalEstimate + late.totalPenalty + distance.totalFee;
        return { vehicle, quote, late, distance, grandTotal };
      }),
    [referenceVehicles, days, lateDays, distanceKm, includeInsurance],
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
          Polymorphic Rate &amp; Penalty Calculator
        </h1>
        <p className="text-[13px] text-[#83939D] mt-0.5">
          Compare Indian INR pricing, duration discounts, late-return penalties, and daily kilometre allowances across every Vehicle subclass.
        </p>
      </div>

      <div className="rounded-[14px] bg-[#13181B] border border-[#1F282E] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <div className="flex justify-between text-[12px] mb-1.5">
            <label htmlFor="calc-days" className="text-[#C5D1D8] font-medium">
              Rental Duration
            </label>
            <span className="font-mono font-semibold text-[#23D3B4]">{days} days</span>
          </div>
          <input
            id="calc-days"
            type="range"
            min={1}
            max={30}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-full accent-[#23D3B4]"
          />
        </div>

        <div>
          <div className="flex justify-between text-[12px] mb-1.5">
            <label htmlFor="calc-late" className="text-[#C5D1D8] font-medium">
              Late Return Days
            </label>
            <span className="font-mono font-semibold text-[#FCD34D]">{lateDays} days</span>
          </div>
          <input
            id="calc-late"
            type="range"
            min={0}
            max={10}
            value={lateDays}
            onChange={(e) => setLateDays(Number(e.target.value))}
            className="w-full accent-[#F59E0B]"
          />
        </div>

        <div>
          <div className="flex justify-between text-[12px] mb-1.5">
            <label htmlFor="calc-km" className="text-[#C5D1D8] font-medium">
              Total Distance
            </label>
            <span className="font-mono font-semibold text-[#38BDF8]">
              {distanceKm.toLocaleString('en-IN')} km
            </span>
          </div>
          <input
            id="calc-km"
            type="range"
            min={50}
            max={4000}
            step={50}
            value={distanceKm}
            onChange={(e) => setDistanceKm(Number(e.target.value))}
            className="w-full accent-[#38BDF8]"
          />
        </div>

        <label className="flex items-center gap-2.5 h-10 px-3 rounded-xl bg-[#0E1417] border border-[#222D34] text-[12.5px] text-[#DCE5E9] cursor-pointer">
          <input
            type="checkbox"
            checked={includeInsurance}
            onChange={(e) => setIncludeInsurance(e.target.checked)}
            className="accent-[#23D3B4]"
          />
          <span>Include Comprehensive Cover</span>
        </label>
      </div>

      <div className="rounded-[14px] bg-[#13181B] border border-[#1F282E] overflow-x-auto">
        <table className="w-full min-w-[860px] text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1F282E] text-[11px] font-medium uppercase tracking-wider text-[#7A8A94]">
              <th className="py-3 px-4">Subclass / Benchmark</th>
              <th className="py-3 px-3">Daily Rate</th>
              <th className="py-3 px-3">Base Charge</th>
              <th className="py-3 px-3">Insurance</th>
              <th className="py-3 px-3">Late Penalty</th>
              <th className="py-3 px-3">Excess Km</th>
              <th className="py-3 px-4 text-right">Estimated Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2328] text-[12.5px]">
            {rows.map(({ vehicle, quote, late, distance, grandTotal }) => (
              <tr key={vehicle.id} className="hover:bg-[#171F23] transition-colors">
                <td className="py-3 px-4">
                  <div className="font-semibold text-[#F1F5F6]">{vehicle.categoryLabel}</div>
                  <div className="font-mono text-[11px] text-[#23D3B4]">
                    {vehicle.className} · <span className="text-[#80909A]">{vehicle.displayName}</span>
                  </div>
                </td>
                <td className="py-3 px-3 font-mono text-[#CBD6DC] tabular-nums">
                  {formatCurrency(vehicle.dailyRate)}/d
                </td>
                <td className="py-3 px-3">
                  <div className="font-mono text-[#F1F5F6] tabular-nums">
                    {formatCurrency(quote.baseCharge)}
                  </div>
                  {quote.adjustmentAmount !== 0 ? (
                    <div
                      className={`text-[10.5px] ${
                        quote.adjustmentAmount < 0 ? 'text-[#34D399]' : 'text-[#FCD34D]'
                      }`}
                    >
                      {quote.adjustmentLabel}
                    </div>
                  ) : null}
                </td>
                <td className="py-3 px-3 font-mono text-[#CBD6DC] tabular-nums">
                  {formatCurrency(quote.insuranceFee)}
                </td>
                <td className="py-3 px-3">
                  <div
                    className={`font-mono tabular-nums ${
                      late.totalPenalty > 0 ? 'text-[#FDA4AF] font-semibold' : 'text-[#6F7F89]'
                    }`}
                  >
                    {formatCurrency(late.totalPenalty)}
                  </div>
                  {lateDays > 0 ? (
                    <div className="text-[10.5px] text-[#7E8E98] max-w-[190px] truncate">
                      {late.ruleDescription}
                    </div>
                  ) : null}
                </td>
                <td className="py-3 px-3">
                  <div
                    className={`font-mono tabular-nums ${
                      distance.totalFee > 0 ? 'text-[#7DD3FC] font-semibold' : 'text-[#6F7F89]'
                    }`}
                  >
                    {formatCurrency(distance.totalFee)}
                  </div>
                  <div className="text-[10.5px] text-[#7E8E98]">
                    {distance.includedKm === null
                      ? 'Unlimited km'
                      : `${distance.includedKm.toLocaleString('en-IN')} km incl.`}
                  </div>
                </td>
                <td className="py-3 px-4 text-right font-mono text-[14px] font-bold text-[#23D3B4] tabular-nums">
                  {formatCurrencyExact(grandTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
