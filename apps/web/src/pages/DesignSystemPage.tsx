import { Info, Plus, Search } from "lucide-react";
import { useState } from "react";
import {
  Badge, Button, Card, Drawer, EmptyState, ErrorState, Input, LoadingIndicator, Modal,
  PageHeader, ResponsiveContainer, Select, Skeleton, Tooltip,
} from "../components/ui";

const SWATCHES = [
  "color-bg", "color-surface", "color-primary", "color-link", "color-accent",
  "color-success", "color-warning", "color-danger", "color-info", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5",
];

/** Development-only reference for the component library. Not part of production navigation. */
export function DesignSystemPage() {
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);

  return (
    <ResponsiveContainer>
      <PageHeader eyebrow="Development" title="Design system" description="Component and token reference. Available in development builds only." />
      <div className="stack">
        <Card title="Color tokens">
          <div className="swatches">
            {SWATCHES.map((t) => (
              <div className="swatch" key={t}>
                <div className="swatch__chip" style={{ background: `var(--${t})` }} />
                <div className="swatch__label">--{t}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Buttons">
          <div className="row">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button leadingIcon={<Plus size={16} aria-hidden="true" />}>With icon</Button>
            <Button loading>Loading</Button>
            <Button disabled>Disabled</Button>
            <Button iconOnly variant="secondary" aria-label="Search"><Search size={18} aria-hidden="true" /></Button>
          </div>
        </Card>

        <Card title="Form controls">
          <div className="grid grid--2">
            <Input label="Asset tag" placeholder="Enter a value" hint="Helper text appears here." />
            <Input label="With error" defaultValue="invalid" error="This value is not valid." />
            <Select label="Select" placeholder="Choose an option" options={[{ value: "a", label: "Option A" }, { value: "b", label: "Option B" }]} />
          </div>
        </Card>

        <Card title="Badges and tooltip">
          <div className="row">
            <Badge>Neutral</Badge><Badge tone="success">Success</Badge><Badge tone="warning">Warning</Badge>
            <Badge tone="danger">Danger</Badge><Badge tone="info">Info</Badge>
            <Tooltip content="Tooltips appear on hover and keyboard focus."><Button variant="ghost" iconOnly aria-label="More information"><Info size={18} aria-hidden="true" /></Button></Tooltip>
          </div>
        </Card>

        <Card title="Overlays">
          <div className="row">
            <Button variant="secondary" onClick={() => setModal(true)}>Open modal</Button>
            <Button variant="secondary" onClick={() => setDrawer(true)}>Open drawer</Button>
          </div>
        </Card>

        <div className="grid grid--2">
          <Card title="Loading"><div className="stack"><LoadingIndicator /><Skeleton height="1rem" /><Skeleton width="70%" height="1rem" /></div></Card>
          <Card title="Empty state" padded={false}><EmptyState title="Nothing here yet" description="Describe what the user can do next." /></Card>
          <Card title="Error state" padded={false}><ErrorState title="Something went wrong" description="Explain the failure and how to recover." action={<Button variant="secondary">Retry</Button>} /></Card>
        </div>
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title="Modal title" footer={<><Button variant="ghost" onClick={() => setModal(false)}>Cancel</Button><Button onClick={() => setModal(false)}>Confirm</Button></>}>
        <p>Focus is trapped inside this dialog. Press Escape to close it.</p>
      </Modal>
      <Drawer open={drawer} onClose={() => setDrawer(false)} title="Drawer title" side="right">
        <p>Drawers share the same focus and keyboard behaviour as modals.</p>
      </Drawer>
    </ResponsiveContainer>
  );
}
