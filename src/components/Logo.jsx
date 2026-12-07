// Animated brand mark. Rendered via <img> so its CSS animations play with no runtime cost.
export default function Logo({ size = 56, className = '' }) {
  return <img className={`logo ${className}`} src="/logo.svg" width={size} height={size} alt="Stream Preview" draggable={false} />;
}
