interface PendingAssetProps {
  label: string;
  detail: string;
  className?: string;
}

export function PendingAsset({ label, detail, className = "" }: PendingAssetProps) {
  return (
    <div className={`pending-asset ${className}`.trim()} role="note">
      <span className="pending-cross" aria-hidden="true" />
      <p className="micro-label">{label}</p>
      <p>{detail}</p>
    </div>
  );
}
