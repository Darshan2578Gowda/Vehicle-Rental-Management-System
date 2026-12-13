import type { VehicleCategory } from '../domain/types';

interface IndianPlateProps {
  plate: string;
  category: VehicleCategory;
  isElectric?: boolean;
  size?: 'sm' | 'md';
}

export function IndianPlate({ plate, category, isElectric, size = 'sm' }: IndianPlateProps) {
  const isElectricPlate = Boolean(isElectric || category === 'electric');
  const frameClass = isElectricPlate
    ? 'border-[#259B5C] bg-[#0F6E3C] text-white'
    : 'border-[#CFD5E0] bg-white text-[#0F141D]';
  const heightClass = size === 'md' ? 'h-6 text-xs' : 'h-[21px] text-[11px]';
  const stripClass = size === 'md' ? 'px-1 text-[7px]' : 'px-[3.5px] text-[6px]';
  const textPadClass = size === 'md' ? 'px-2' : 'px-1.5';

  return (
    <span
      className={`inline-flex shrink-0 items-stretch overflow-hidden rounded-[3px] border font-mono font-semibold uppercase tracking-[0.06em] shadow-[0_0.5px_0_rgba(15,20,29,0.06)] ${frameClass} ${heightClass}`}
      aria-label={`Registration plate ${plate}${isElectricPlate ? ' electric vehicle' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`flex select-none flex-col items-center justify-center bg-[#1D4ED8] font-sans font-bold leading-none tracking-tight text-white ${stripClass}`}
      >
        IND
      </span>
      <span className={`inline-flex items-center whitespace-nowrap leading-none ${textPadClass}`}>
        {plate}
      </span>
    </span>
  );
}
