"use client";
import { useState } from "react";
import { Camera } from "lucide-react";
import { ActionButton, type ActionStatus } from "@/components/ui/ActionButton";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ChoiceChips, ToggleChip } from "@/components/ui/Chips";
import { Dialog } from "@/components/ui/Dialog";
import { IconTile, PageIcon } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { Segments, Tabs, tabIds } from "@/components/ui/Segments";
import { SeverityMeter } from "@/components/ui/SeverityMeter";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { Switch } from "@/components/ui/Switch";
import { Tooltip } from "@/components/ui/Tooltip";
import { CountUp } from "@/components/motion/CountUp";
import { BARRIER_TYPES, BARRIER_SOURCES, BARRIER_TYPE_LABELS, SOURCE_LABELS } from "@/lib/barriers";
import { BARRIER_DRAWINGS, PLACE_DRAWINGS, SOURCE_DRAWINGS } from "@/lib/drawings";
import { DESTINATION_TYPES } from "@/components/barriers/place-types";
import { PLACE_TONES, SOURCE_TONES } from "@/lib/tones";
import { NAV_ITEMS } from "@/lib/navigation";

export function KitDemo() {
  const [status, setStatus] = useState<ActionStatus>("idle");
  const [chip, setChip] = useState("all");
  const [on, setOn] = useState(true);
  const [seg, setSeg] = useState("before");
  const [tab, setTab] = useState("list");
  const [open, setOpen] = useState(false);
  return (
    <div className="af-page space-y-12 py-14">
      <div className="flex flex-wrap items-center gap-4">
        <button className="af-button-primary">Find a city</button>
        <button className="af-button-secondary">Download summary</button>
        <button className="af-button-primary" disabled>Not yet</button>
        <Tooltip text="Take a photo">{() => <button aria-label="Take a photo" className="af-icon-button"><Camera className="size-5" /></button>}</Tooltip>
        {(["idle","pending","success","error"] as const).map((s) => <ActionButton key={s} status={s} pendingLabel="Running…" successLabel="Plan ready" errorLabel="Run failed">Run plan</ActionButton>)}
        <ActionButton data-testid="run" status={status} onClick={() => { setStatus("pending"); setTimeout(() => setStatus("success"), 700); }} pendingLabel="Running…" successLabel="Plan ready" errorLabel="Run failed">Live button</ActionButton>
        <button className="af-button-secondary" onClick={() => setOpen(true)}>Open dialog</button>
      </div>
      <Dialog title="How this is worked out" isOpen={open} onClose={() => setOpen(false)}><p className="p-6 pt-0">Text in the dialog.</p></Dialog>
      <ChoiceChips legend="Data source" value={chip} onChange={setChip} options={[{value:"all",label:"All sources"},{value:"demo",label:"Sample"},{value:"live",label:"Live reports"}]} />
      <div className="flex flex-wrap gap-2">{DESTINATION_TYPES.map((t) => <ToggleChip key={t.id} isOn={on} onToggle={setOn}>{t.label}</ToggleChip>)}</div>
      <div className="flex flex-wrap items-center gap-8">
        <Segments label="Compare" className="w-72" value={seg} onChange={setSeg} segments={[{value:"before",label:"Before"},{value:"after",label:"After repairs"}]} />
        <Tabs idPrefix="kit" label="View" className="w-80" value={tab} onChange={setTab} segments={[{value:"list",label:"List"},{value:"plan",label:"Plan"},{value:"route",label:"Route"}]} />
        <div role="tabpanel" id={tabIds("kit", tab).panel} aria-labelledby={tabIds("kit", tab).tab}>{tab}</div>
        <Switch isOn={on} onToggle={setOn}>Weight by need</Switch>
        <ProgressRing done={3} total={5} label="3 of 5 steps done">3/5</ProgressRing>
        <ProgressRing done={13} total={20} label="13 of 20" className="size-20">13</ProgressRing>
        <span className="af-figure text-accent"><CountUp value={5997} /></span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {BARRIER_TYPES.map((t) => <div key={t} className="af-card af-tilt flex flex-col gap-3 p-5"><IconTile drawing={BARRIER_DRAWINGS[t]} tone="text-severity-3" className="size-14" /><b>{BARRIER_TYPE_LABELS[t]}</b></div>)}
        {BARRIER_SOURCES.map((t) => <div key={t} className="af-card af-lift flex flex-col gap-3 p-5"><IconTile drawing={SOURCE_DRAWINGS[t]} tone={SOURCE_TONES[t]} className="size-14" /><b>{SOURCE_LABELS[t]}</b></div>)}
        {DESTINATION_TYPES.map((t) => <div key={t.id} className="af-card af-lift flex flex-col gap-3 p-5"><IconTile drawing={PLACE_DRAWINGS[t.id]} tone={PLACE_TONES[t.id]} className="size-14" /><b>{t.label}</b></div>)}
      </div>
      <div className="flex flex-wrap gap-6">{NAV_ITEMS.map((i) => <PageIcon key={i.href} href={i.href} className="size-10 text-accent" />)}</div>
      <div className="flex flex-wrap items-center gap-3">
        <Badge label="Verified" tone="success" /><Badge label="Pending" tone="warning" /><Badge label="Modeled estimate" tone="modeled" /><Badge label="Rejected" /><Badge label="Repair planned" tone="info" />
        {([1,2,3,4,5] as const).map((s) => <SeverityMeter key={s} severity={s} />)}
      </div>
      <Notice label="Limits">Results are modeled estimates. They are not official inspections.</Notice>
      <Notice label="Limits" tone="warning">Nobody has checked these barriers on site.</Notice>
      <Skeleton label="Loading" className="h-28 rounded-card" />
      <div className="grid gap-5 lg:grid-cols-3">
        <StatePanel kind="empty" title="No reports yet" action={<a className="af-button-primary" href="/report">Report a barrier</a>}>Reports show here as soon as someone sends one.</StatePanel>
        <StatePanel kind="error" title="The planner did not answer" onRetry={() => {}}>It may be busy. Your settings are kept.</StatePanel>
        <StatePanel kind="missing" title="This street is not on our map" action={<a className="af-button-primary" href="/">Go to the overview</a>}>Check the address, or start from the overview.</StatePanel>
      </div>
      <Card title="A titled card"><p>Body text for reading, set in Atkinson Hyperlegible Next. It stays under eighty characters a line.</p></Card>
      <label className="af-label max-w-sm">Budget<input className="af-input" placeholder="2000" /></label>
      <label className="af-label max-w-sm">Traveler<select className="af-select"><option>Manual wheelchair</option></select></label>
    </div>
  );
}
