import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatCurrency } from '../domain/dates';
import { FLEET_HUB_OPTIONS, getHubShortCity } from '../domain/gps';
import type { RentalFleetManager } from '../domain/RentalFleetManager';
import type { PortalRole, VehicleCategory } from '../domain/types';
import type { Vehicle } from '../domain/vehicles';
import { VehiclePhoto } from './VehiclePhoto';

interface AiAssistantViewProps {
  manager: RentalFleetManager;
  authToken: string;
  role: PortalRole;
  onRentVehicle: (vehicle: Vehicle) => void;
  onOpenQr: (vehicle: Vehicle) => void;
  onInspectVehicle: (vehicle: Vehicle) => void;
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  recommendedVehicleIds?: string[];
  policyHighlights?: string[];
}

const STARTER_PROMPTS = [
  'Best 7-seater SUV available under ₹3,500/day for a 4-day Coorg family trip?',
  'Recommend an economical hatchback under ₹1,500/day with weekly discount.',
  'Explain cancellation refund slabs, late-return penalties, and mileage limits.',
  'Which EV scooter or commuter bike is best for 5 days in Bengaluru?',
];

export function AiAssistantView({
  manager,
  authToken,
  role,
  onRentVehicle,
  onOpenQr,
  onInspectVehicle,
}: AiAssistantViewProps) {
  const vehicles = useMemo(() => manager.listVehicles(), [manager]);
  const vehicleById = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const [budgetPerDay, setBudgetPerDay] = useState('3500');
  const [city, setCity] = useState('all');
  const [category, setCategory] = useState<'all' | VehicleCategory>('all');
  const [days, setDays] = useState('3');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Namaste! Ask me to recommend vehicles from our live ${vehicles.length}-vehicle Indian fleet based on your daily ₹ budget, city hub, passenger count, or trip length—or ask about driving licence verification, cancellation refunds, mileage limits, and loyalty discounts.`,
      policyHighlights: [
        '48+ hrs cancel = 100% refund',
        'Loyalty: 1 pt/₹100 · redeem up to 15%',
        'Valid Indian MoRTH DL mandatory',
      ],
    },
  ]);

  // Transparent deterministic local budget matcher (separate from AI chat)
  const quickMatches = useMemo(() => {
    const maxRate = Number(budgetPerDay) || 100_000;
    const cityToken =
      city === 'all' ? '' : city.split(',')[0].replace(/hub/i, '').trim().toLowerCase();
    return vehicles
      .filter((v) => {
        if (!v.isAvailable()) return false;
        if (v.dailyRate > maxRate) return false;
        if (category !== 'all' && v.category !== category) return false;
        if (cityToken && !v.location.toLowerCase().includes(cityToken)) return false;
        return true;
      })
      .sort((a, b) => b.dailyRate - a.dailyRate)
      .slice(0, 4);
  }, [budgetPerDay, category, city, vehicles]);

  async function sendQuestion(promptText: string) {
    const cleaned = promptText.trim();
    if (!cleaned || loading) return;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleaned,
    };
    const nextHistory = [...messages, userMsg]
      .filter((m): m is AssistantMessage & { role: 'user' | 'assistant' } =>
        m.role === 'user' || m.role === 'assistant',
      )
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const compactFleet = vehicles.map((v) => ({
        id: v.id,
        name: v.displayName,
        category: v.category,
        dailyRate: v.dailyRate,
        status: v.status,
        location: v.location,
        specs: v.getSpecificationSummary(),
        dailyKmLimit: v.dailyKmLimit,
        extraKmRate: v.extraKmRate,
        conditionGrade: v.conditionGrade,
      }));

      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          message: cleaned,
          filters: {
            budgetPerDay: Number(budgetPerDay) || undefined,
            city: city === 'all' ? undefined : city,
            category: category === 'all' ? undefined : category,
            days: Number(days) || undefined,
          },
          history: nextHistory,
          fleet: compactFleet,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        recommendedVehicleIds?: string[];
        policyHighlights?: string[];
        error?: string;
      };

      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'error',
            text: data.error || 'The AI concierge returned an error. Please try again.',
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply ?? '',
          recommendedVehicleIds: data.recommendedVehicleIds ?? [],
          policyHighlights: data.policyHighlights ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'error',
          text: 'Network error while contacting the AI concierge server. Please check your connection and try again.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    void sendQuestion(input);
  }

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="font-display text-[24px] sm:text-[27px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
          AI Rental Concierge
        </h1>
        <p className="mt-1 text-[13px] text-[#8A9AA4]">
          Get live vehicle suggestions tailored to your Indian rupee budget, check availability across 15 Karnataka hubs, and review rental policies.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_0.9fr] gap-4 items-start">
        {/* AI Chat Workspace */}
        <section
          aria-label="AI recommendation chat"
          className="rounded-xl border border-[#1F282E] bg-[#13181B] flex flex-col min-h-[600px] xl:h-[calc(100vh-146px)] overflow-hidden"
        >
          {/* Trip preference strip */}
          <div className="p-3.5 border-b border-[#1E272D] bg-[#0F1417] grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
            <div>
              <label htmlFor="ai-budget" className="block text-[10.5px] text-[#7E8F99] mb-1">
                Max Budget (₹/day)
              </label>
              <input
                id="ai-budget"
                type="number"
                min={450}
                max={70000}
                step={250}
                value={budgetPerDay}
                onChange={(e) => setBudgetPerDay(e.target.value)}
                className="w-full h-8.5 px-2.5 rounded-lg bg-[#151C20] border border-[#253139] font-mono text-[#F4F8F9] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ai-category" className="block text-[10.5px] text-[#7E8F99] mb-1">
                Category
              </label>
              <select
                id="ai-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as 'all' | VehicleCategory)}
                className="w-full h-8.5 px-2 rounded-lg bg-[#151C20] border border-[#253139] text-[#F4F8F9]"
              >
                <option value="all">All Classes</option>
                <option value="basic">Basic Cars</option>
                <option value="sedan">Cars / Sedans</option>
                <option value="suv">XUV / SUV / MPV</option>
                <option value="electric">Electric EV</option>
                <option value="motorcycle">Bikes & Scooters</option>
                <option value="pickup">Pickup Trucks</option>
                <option value="sports">Sports Cars</option>
              </select>
            </div>
            <div>
              <label htmlFor="ai-city" className="block text-[10.5px] text-[#7E8F99] mb-1">
                Preferred Hub
              </label>
              <select
                id="ai-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-8.5 px-2 rounded-lg bg-[#151C20] border border-[#253139] text-[#F4F8F9]"
              >
                <option value="all">All Karnataka</option>
                {FLEET_HUB_OPTIONS.map((hub) => (
                  <option key={hub} value={hub}>
                    {getHubShortCity(hub)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ai-days" className="block text-[10.5px] text-[#7E8F99] mb-1">
                Trip Days
              </label>
              <input
                id="ai-days"
                type="number"
                min={1}
                max={60}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="w-full h-8.5 px-2.5 rounded-lg bg-[#151C20] border border-[#253139] font-mono text-[#F4F8F9] tabular-nums"
              />
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#23D3B4] text-[#051815] px-4 py-2.5 text-[13px] font-medium leading-relaxed">
                      {msg.text}
                    </div>
                  </div>
                );
              }
              if (msg.role === 'error') {
                return (
                  <div
                    key={msg.id}
                    role="alert"
                    className="max-w-[88%] rounded-xl bg-[#38141D] border border-[#6E2235] px-4 py-3 text-[12.5px] text-[#FDA4AF] flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>{msg.text}</div>
                  </div>
                );
              }

              const matchedVehicles = (msg.recommendedVehicleIds ?? [])
                .map((id) => vehicleById.get(id))
                .filter((v): v is Vehicle => Boolean(v));

              return (
                <div key={msg.id} className="space-y-2.5 max-w-[92%]">
                  <div className="rounded-2xl rounded-bl-sm bg-[#182025] border border-[#253138] px-4 py-3 text-[13px] text-[#E4ECEF] leading-relaxed whitespace-pre-line">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#23D3B4] mb-1">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Concierge Recommendation</span>
                    </div>
                    <div>{msg.text}</div>
                    {msg.policyHighlights && msg.policyHighlights.length > 0 ? (
                      <div className="mt-2.5 pt-2 border-t border-[#26333B] flex flex-wrap gap-1.5">
                        {msg.policyHighlights.map((tip) => (
                          <span
                            key={tip}
                            className="px-2 py-0.5 rounded bg-[#102623] border border-[#1E4740] text-[11px] text-[#8CECD9]"
                          >
                            {tip}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {matchedVehicles.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {matchedVehicles.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl border border-[#243037] bg-[#101619] overflow-hidden flex flex-col"
                        >
                          <div className="h-28 bg-[#0B0F12]">
                            <VehiclePhoto
                              src={v.imageUrl}
                              alt={v.displayName}
                              label={v.displayName}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="font-display text-[13.5px] font-bold text-[#F4F8F9] truncate">
                                {v.displayName}
                              </div>
                              <div className="text-[11px] text-[#8A9AA4] truncate">
                                {getHubShortCity(v.location)} · {v.getSpecificationSummary()}
                              </div>
                              <div className="mt-1 font-mono text-[13px] font-semibold text-[#23D3B4] tabular-nums">
                                {formatCurrency(v.dailyRate)}/day
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              {v.isAvailable() ? (
                                <button
                                  type="button"
                                  onClick={() => onRentVehicle(v)}
                                  className="flex-1 py-1.5 rounded-lg bg-[#23D3B4] text-[#051815] text-[11.5px] font-semibold hover:bg-[#3CE0C3]"
                                >
                                  Book Now
                                </button>
                              ) : (
                                <span className="flex-1 py-1.5 text-center rounded-lg bg-[#242E34] text-[#98A7B0] text-[11px] capitalize">
                                  {v.status}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenQr(v)}
                                aria-label={`QR pass for ${v.displayName}`}
                                className="p-1.5 rounded-lg bg-[#192227] border border-[#28353D] text-[#D5DFE4] hover:border-[#23D3B4]"
                              >
                                <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              {role === 'owner' ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectVehicle(v)}
                                  className="px-2 py-1.5 rounded-lg bg-[#192227] border border-[#28353D] text-[11px] text-[#D5DFE4] hover:border-[#23D3B4]"
                                >
                                  Specs
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {loading ? (
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#182025] border border-[#253138] text-[12.5px] text-[#9EB0BA]">
                <Loader2 className="w-4 h-4 animate-spin text-[#23D3B4]" aria-hidden="true" />
                <span>Searching fleet & calculating INR recommendation…</span>
              </div>
            ) : null}
          </div>

          {/* Starter prompt chips + input bar */}
          <div className="p-3.5 border-t border-[#1E272D] bg-[#0F1417] space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendQuestion(q)}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-[#161E23] hover:bg-[#1E2930] border border-[#243038] text-[#B5C3CC] hover:text-white text-left transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label htmlFor="ai-prompt-input" className="sr-only">
                Ask the rental assistant
              </label>
              <input
                id="ai-prompt-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about suitable cars, weekend quotes in ₹, or Indian rental rules..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#151C20] border border-[#26323A] text-[13px] text-[#F4F8F9] placeholder:text-[#6B7B85]"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="h-10 px-4 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ask</span>
              </button>
            </form>
          </div>
        </section>

        {/* Separate deterministic filter & policy reference column (transparently labeled) */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[15px] font-bold text-[#F4F8F9] inline-flex items-center gap-1.5">
                <Search className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
                <span>Instant Budget Matches</span>
              </h2>
              <span className="text-[11px] font-mono text-[#7E8F99]">
                ≤ {formatCurrency(Number(budgetPerDay) || 0)}/d
              </span>
            </div>
            {quickMatches.length === 0 ? (
              <p className="text-[12px] text-[#83939D]">
                No available vehicles fit that exact budget & hub filter. Raise the daily cap or switch hub to All Karnataka.
              </p>
            ) : (
              <div className="divide-y divide-[#1E272D]">
                {quickMatches.map((v) => {
                  const estDays = Math.max(1, Number(days) || 1);
                  const quote = v.calculateRentalQuote(estDays, false);
                  return (
                    <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#EDF2F4] truncate">
                          {v.displayName}
                        </div>
                        <div className="text-[11px] text-[#7E8F99] truncate">
                          {getHubShortCity(v.location)} · {formatCurrency(v.dailyRate)}/d · {estDays}d est.{' '}
                          <span className="font-mono text-[#C7D4DC]">
                            {formatCurrency(quote.baseCharge)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRentVehicle(v)}
                        className="px-2.5 py-1 rounded-lg bg-[#1A252B] hover:bg-[#23D3B4] text-[#D7E2E7] hover:text-[#051815] text-[11.5px] font-semibold shrink-0 transition-colors"
                      >
                        Rent
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#1F282E] bg-[#13181B] p-4 space-y-2.5 text-[12px] text-[#9EADB6]">
            <h2 className="font-display text-[15px] font-bold text-[#F4F8F9] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#23D3B4]" aria-hidden="true" />
              <span>Indian Rental Policy Guide</span>
            </h2>
            <div className="space-y-2">
              <div className="p-2.5 rounded-lg bg-[#0F1417] border border-[#1E272D]">
                <div className="font-semibold text-[#E5EDF0]">Driving Licence & Age</div>
                <p className="mt-0.5 text-[11.5px]">
                  15-char MoRTH DL verified at booking (e.g., KA01 2019 0044218). Age 18+ for hatchbacks, sedans, EVs & two-wheelers; 21+ for Sports & Pickup Trucks.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1417] border border-[#1E272D]">
                <div className="font-semibold text-[#E5EDF0]">Cancellation Refunds</div>
                <p className="mt-0.5 text-[11.5px]">
                  48+ hrs prior: 100% refund · 24–48 hrs: 10% fee · &lt;24 hrs: 25% fee · Mid-trip: used days + 20% fee on remainder.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1417] border border-[#1E272D]">
                <div className="font-semibold text-[#E5EDF0]">Daily Kilometre Limits</div>
                <p className="mt-0.5 text-[11.5px]">
                  Basic 240 km (₹9/km), Sedan 280 km (₹13/km), SUV 300 km (₹17/km), Pickup 260 km (₹18/km), Bike 200 km (₹7/km), Sports 160 km (₹60/km), EV Unlimited.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0F1417] border border-[#1E272D]">
                <div className="font-semibold text-[#E5EDF0]">Loyalty Rewards</div>
                <p className="mt-0.5 text-[11.5px]">
                  Earn 1 pt per ₹100 on completed returns. Redeem 1 pt = ₹1 (up to 15% of base fare). Silver / Gold (1,000+) / Platinum (2,500+).
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
