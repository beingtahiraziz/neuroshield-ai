// Modern panel card. Optional id lets dashboard sections be link targets
// for the sidebar; subtitle and action render in the card header.

export function Card({
  title,
  subtitle,
  action,
  id,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={className ? `card ${className}` : "card"} id={id}>
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p className="card-sub">{subtitle}</p> : null}
        </div>
        {action ? <span className="card-action">{action}</span> : null}
      </div>
      {children}
    </section>
  );
}
