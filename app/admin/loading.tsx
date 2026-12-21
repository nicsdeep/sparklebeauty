/** Shown the moment an admin link is clicked, while the next page loads. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-56 rounded-xl bg-white" />
      <div className="grid grid-cols-2 gap-3 lg:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 rounded-2xl border border-line bg-white lg:h-28" />)}
      </div>
      <div className="h-96 rounded-2xl border border-line bg-white" />
    </div>
  );
}
