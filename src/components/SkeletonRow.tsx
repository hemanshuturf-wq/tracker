export default function SkeletonRow() {
  return (
    <div className="surface-card flex items-center gap-3.5 p-3.5">
      <div className="skeleton h-10 w-10 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <div className="skeleton h-4 w-24 rounded-md" />
          <div className="skeleton h-3 w-36 rounded-md" />
        </div>
        <div className="skeleton h-3 w-2/3 rounded-md" />
      </div>
      <div className="skeleton hidden h-4 w-16 rounded-md sm:block" />
    </div>
  );
}
