import { Wrench } from "lucide-react";

export function BrandMark() {
  return (
    <>
      <span className="brand-mark" aria-hidden="true">
        <Wrench size={16} />
      </span>
      <span className="brand-name">MaintIQ</span>
    </>
  );
}
