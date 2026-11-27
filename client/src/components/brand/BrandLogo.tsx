import { cn } from '@/lib/cn';
import { BRAND } from '@/lib/brand';

interface Props {
  variant?: 'full' | 'mark';
  /** 'auto' follows light/dark theme; 'onDark' always uses the white version (navy backgrounds) */
  tone?: 'auto' | 'onDark';
  className?: string;
}

export function BrandLogo({ variant = 'full', tone = 'auto', className }: Props) {
  const base = `/brand/devshuora-${variant === 'full' ? 'logo' : 'mark'}`;
  const alt = BRAND.company;
  if (tone === 'onDark') return <img src={`${base}-white.png`} alt={alt} className={className} />;
  return (
    <>
      <img src={`${base}.png`} alt={alt} className={cn('dark:hidden', className)} />
      <img src={`${base}-white.png`} alt={alt} className={cn('hidden dark:block', className)} />
    </>
  );
}
