export default function Skeleton() {
  return (
    <div role="status" className="skeleton">
      <span>Loading…</span>
      <div aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
