import Button from "./Button";

export default function Pagination({ page, totalPages, hasPrev, hasNext, onPrev, onNext }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="text-sm text-slate-600">
        Page {page} of {totalPages}
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={!hasPrev} onClick={onPrev}>
          Previous
        </Button>
        <Button variant="secondary" disabled={!hasNext} onClick={onNext}>
          Next
        </Button>
      </div>
    </div>
  );
}

