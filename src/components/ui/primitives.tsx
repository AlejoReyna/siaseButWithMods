import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card" className={cx('st-card', className)} {...props} />;
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-header" className={cx('st-card-header', className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 data-slot="card-title" className={cx('st-card-title', className)} {...props} />;
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p data-slot="card-description" className={cx('st-card-description', className)} {...props} />
  );
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-content" className={cx('st-card-content', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-footer" className={cx('st-card-footer', className)} {...props} />;
}

export type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'outline'
  | 'blue'
  | 'gold'
  | 'success'
  | 'destructive';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = 'outline', className, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cx('st-badge', `st-badge--${variant}`, className)}
      {...props}
    />
  );
}

export type ButtonVariant = 'primary' | 'outline' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'default' | 'sm' | 'pill' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'outline',
  size = 'default',
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cx('st-btn', `st-btn--${variant}`, `st-btn--${size}`, className)}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input data-slot="input" className={cx('st-input', className)} {...props} />;
}

export function Separator({ className }: { className?: string }) {
  return <div data-slot="separator" role="separator" className={cx('st-separator', className)} />;
}

export function Progress({
  value,
  label,
  className
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cx('st-progress', className)}
    >
      <div className="st-progress-indicator" style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span data-slot="skeleton" aria-hidden="true" className={cx('st-skeleton', className)} />;
}

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div data-slot="table-container" className="st-table-wrap">
      <table data-slot="table" className={cx('st-table', className)} {...props} />
    </div>
  );
}

export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="st-skeleton-feed" aria-busy="true" aria-label="Cargando contenido">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="st-skeleton-post">
          <Skeleton className="st-skeleton--avatar" />
          <div className="st-skeleton-body">
            <div className="st-skeleton-row">
              <Skeleton className="st-skeleton--author" />
              <Skeleton className="st-skeleton--date" />
            </div>
            <Skeleton className="st-skeleton--line" />
            <Skeleton className="st-skeleton--line-short" />
            {index === 0 ? <Skeleton className="st-skeleton--media" /> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyBlock({
  title,
  description,
  actionLabel,
  onAction,
  icon
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
}) {
  return (
    <div data-slot="empty-state" className="st-state">
      <div className="st-state-icon" aria-hidden="true">
        {icon ?? <Inbox size={24} strokeWidth={1.85} />}
      </div>
      <h3 className="st-state-title">{title}</h3>
      <p className="st-state-copy">{description}</p>
      {actionLabel && onAction ? (
        <Button variant="outline" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function ErrorBlock({
  title = 'No se pudo actualizar SIASE',
  description = 'Es posible que tu sesión haya expirado o que el servidor no haya respondido a tiempo.',
  onRetry
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div data-slot="error-state" role="alert" className="st-state st-state--error">
      <div className="st-state-icon st-state-icon--error" aria-hidden="true">
        <AlertCircle size={24} strokeWidth={1.85} />
      </div>
      <h3 className="st-state-title">{title}</h3>
      <p className="st-state-copy">{description}</p>
      {onRetry ? (
        <Button variant="primary" size="sm" onClick={onRetry}>
          <RefreshCw size={15} strokeWidth={1.85} aria-hidden="true" />
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}
