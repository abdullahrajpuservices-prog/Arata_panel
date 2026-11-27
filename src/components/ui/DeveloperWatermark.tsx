export const DEVELOPER_CREDIT = 'Made By @its_blaze7';

export function DeveloperWatermark() {
  return (
    <p className="developer-watermark" data-testid="developer-watermark">
      {DEVELOPER_CREDIT}
    </p>
  );
}
