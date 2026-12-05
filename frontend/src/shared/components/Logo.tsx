import { cn } from '../../utils/helpers';

export const LOGO_URL = '/academix-icon.svg';

interface LogoProps {
  /** Controls the rendered height of the logo image */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
  /** Whether to render the "AcademiX" wordmark beside the logo */
  showText?: boolean;
  /** Whether to show a mini "AI" or "PRO" pill badge */
  showBadge?: boolean;
  badgeText?: string;
  /** Extra classes on the wrapping flex container */
  className?: string;
  /** Extra classes on the <img> element */
  imgClassName?: string;
  /** Extra classes on the wordmark <span> */
  textClassName?: string;
  /** Optional click handler */
  onClick?: () => void;
}

/**
 * Reusable AcademiX brand logo component.
 */
export default function Logo({
  size = 'md',
  showText = true,
  showBadge = false,
  badgeText = 'AI',
  className,
  imgClassName,
  textClassName,
  onClick,
}: LogoProps) {
  const sizeClass = {
    sm: 'h-7',
    md: 'h-8',
    lg: 'h-10',
    xl: 'h-14',
    xxl: 'h-40',
  }[size];

  const textSize = {
    sm: 'text-[15px]',
    md: 'text-base font-bold',
    lg: 'text-lg font-bold',
    xl: 'text-2xl font-bold',
    xxl: 'text-5xl font-extrabold',
  }[size];

  return (
    <div 
      className={cn('flex items-center gap-2.5 group select-none', className)}
      onClick={onClick}
    >
      <div className={cn(
        "relative rounded-xl flex items-center justify-center transition-all duration-300",
        size === 'sm' ? "p-0.5" : "p-1"
      )}>
        <img
          src={LOGO_URL}
          alt="AcademiX logo"
          className={cn('w-auto object-contain transition-transform duration-300 group-hover:scale-105', sizeClass, imgClassName)}
          draggable={false}
        />
      </div>
      {showText && (
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'tracking-tight text-text-primary group-hover:text-accent transition-colors font-bold',
              textSize,
              textClassName,
            )}
          >
            Academi<span className="text-accent font-extrabold">X</span>
          </span>
          {showBadge && (
            <span className="px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider rounded-full bg-pastel-pink-soft text-pastel-pink-ink border border-pastel-pink/40">
              {badgeText}
            </span>
          )}
        </div>
      )}
    </div>
  );
}


