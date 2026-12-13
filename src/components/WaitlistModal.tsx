import { useState } from 'react';
import { BellPlus, X } from 'lucide-react';
import type { Vehicle } from '../domain/vehicles';
import { addDaysIso } from '../domain/dates';

interface WaitlistModalProps {
  vehicle: Vehicle;
  today: string;
  onClose: () => void;
  onSubmit: (input: {
    vehicleId: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    preferredDate: string;
    notes: string;
  }) => void;
}

export function WaitlistModal({ vehicle, today, onClose, onSubmit }: WaitlistModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [preferredDate, setPreferredDate] = useState(addDaysIso(today, 2));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    try {
      onSubmit({
        vehicleId: vehicle.id,
        customerName,
        customerPhone,
        customerEmail,
        preferredDate,
        notes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add waiting-list request.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close waiting list dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Join waiting list for ${vehicle.displayName}`}
        className="relative w-full max-w-[440px] rounded-2xl bg-[#11171A] border border-[#243037] shadow-2xl p-5 text-[#EEF3F4]"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="font-display text-[18px] font-bold text-[#F4F8F9] inline-flex items-center gap-2">
              <BellPlus className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
              <span>Join Smart Waiting List</span>
            </h2>
            <p className="text-[12px] text-[#8E9CA5] truncate mt-0.5">
              {vehicle.displayName} ({vehicle.plateNumber})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#8D9CA5] hover:text-white hover:bg-[#1B2429]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="wl-name" className="block text-[12px] text-[#C5D1D8] mb-1">
              Customer Full Name
            </label>
            <input
              id="wl-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g., Priya Nair"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="wl-phone" className="block text-[12px] text-[#C5D1D8] mb-1">
                Indian Mobile (+91)
              </label>
              <input
                id="wl-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 98450 12345"
                className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
                required
              />
            </div>
            <div>
              <label htmlFor="wl-date" className="block text-[12px] text-[#C5D1D8] mb-1">
                Preferred Pickup
              </label>
              <input
                id="wl-date"
                type="date"
                value={preferredDate}
                min={today}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
                required
              />
            </div>
          </div>
          <div>
            <label htmlFor="wl-email" className="block text-[12px] text-[#C5D1D8] mb-1">
              Email Address
            </label>
            <input
              id="wl-email"
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="priya.nair@example.in"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
              required
            />
          </div>
          <div>
            <label htmlFor="wl-notes" className="block text-[12px] text-[#C5D1D8] mb-1">
              Trip Note (optional)
            </label>
            <input
              id="wl-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Weekend Coorg trip, morning pickup preferred"
              className="w-full h-9.5 px-3 rounded-lg bg-[#0E1316] border border-[#28343C] text-[13px] text-[#F4F8F9]"
            />
          </div>

          {error ? (
            <div className="p-2.5 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
              {error}
            </div>
          ) : null}

          <p className="text-[11.5px] text-[#7E8F99]">
            Automatic alert activates in Operations → Waiting List as soon as this vehicle is
            returned, cancelled, or released from maintenance.
          </p>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13px] font-semibold"
          >
            Add to Waiting List
          </button>
        </form>
      </div>
    </div>
  );
}
