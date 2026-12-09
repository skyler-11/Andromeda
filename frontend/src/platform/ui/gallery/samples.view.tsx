import { DocumentTextIcon, NoSymbolIcon, Squares2X2Icon as OverviewIcon } from '@heroicons/react/16/solid'
import { ArrowDownTrayIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/20/solid'
import { Cog6ToothIcon, InboxIcon, ListBulletIcon, Squares2X2Icon, TableCellsIcon } from '@heroicons/react/24/outline'
import { useId, useState, type ReactNode } from 'react'

import { Alert } from '@/platform/ui/core/Alert.view'
import { Badge } from '@/platform/ui/core/Badge.view'
import { BrandMark } from '@/platform/ui/core/BrandMark.view'
import { Button, IconButton } from '@/platform/ui/core/Button.view'
import { Card, CardBody, CardFooter, CardHeader } from '@/platform/ui/core/Card.view'
import { Dropdown } from '@/platform/ui/core/Dropdown.view'
import { EmptyState } from '@/platform/ui/core/EmptyState.view'
import { IconTile } from '@/platform/ui/core/IconTile.view'
import { Skeleton } from '@/platform/ui/core/Skeleton.view'
import { Spinner } from '@/platform/ui/core/Spinner.view'
import { Tabs } from '@/platform/ui/core/Tabs.view'
import type { Tint } from '@/platform/ui/core/tone'
import { Tooltip } from '@/platform/ui/core/Tooltip.view'
import { Breadcrumb } from '@/platform/ui/data-display/Breadcrumb.view'
import { DataTable, type Column } from '@/platform/ui/data-display/DataTable.view'
import { Pagination } from '@/platform/ui/data-display/Pagination.view'
import { Checkbox, RadioGroup } from '@/platform/ui/forms/Choice.view'
import { Field } from '@/platform/ui/forms/Field.view'
import { OptionTiles } from '@/platform/ui/forms/OptionTiles.view'
import { DateInput, Input, Textarea } from '@/platform/ui/forms/Input.view'
import { SearchInput } from '@/platform/ui/forms/SearchInput.view'
import { Select } from '@/platform/ui/forms/Select.view'
import { Switch } from '@/platform/ui/forms/Switch.view'

const TINTS: Tint[] = ['primary', 'secondary', 'neutral', 'info', 'success', 'warning', 'danger']

export function GallerySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold tracking-wide text-fg-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

export function CoreSamples() {
  return (
    <>
      <GallerySection title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline" icon={ArrowDownTrayIcon}>
            Outline
          </Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" icon={TrashIcon}>
            Danger
          </Button>
          <Button loading>Saving…</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button disabled>Disabled</Button>
          <Tooltip content="Edit settings">
            <IconButton icon={Cog6ToothIcon} label="Settings" />
          </Tooltip>
        </div>
      </GallerySection>
      <GallerySection title="Badges and alerts">
        <div className="flex flex-wrap gap-2">
          {TINTS.map((tone) => (
            <Badge key={tone} tone={tone} dot={tone === 'success'}>
              {tone}
            </Badge>
          ))}
        </div>
        <Alert tone="info" title="Information">
          Something worth knowing.
        </Alert>
        <Alert tone="success">Saved.</Alert>
        <Alert tone="warning">Check the dates before submitting.</Alert>
        <Alert tone="danger" onDismiss={() => undefined}>
          The request failed.
        </Alert>
      </GallerySection>
      <GallerySection title="Brand mark and icon tiles">
        <div className="flex flex-wrap items-center gap-3">
          <BrandMark name="Sample App" size="sm" />
          <BrandMark name="Sample App" />
          <BrandMark name="Sample App" size="lg" />
          {TINTS.map((tint) => (
            <IconTile key={tint} icon={tint === 'neutral' ? InboxIcon : Cog6ToothIcon} tint={tint} />
          ))}
        </div>
        <Alert tone="danger" reference="4f1c2a9e7d3b4c51a0e2">
          The request failed. Quote the reference when you contact support.
        </Alert>
      </GallerySection>
      <GallerySection title="Card, tabs and menu">
        <Card>
          <CardHeader title="Card title" description="Header, body and footer" actions={<Badge tone="info">New</Badge>} />
          <CardBody>
            <Tabs
              label="Example tabs"
              tabs={[
                { id: 'one', label: 'Overview', icon: OverviewIcon, content: <p>Overview content.</p> },
                { id: 'two', label: 'Details', icon: DocumentTextIcon, content: <p>Details content.</p> },
                { id: 'three', label: 'Disabled', icon: NoSymbolIcon, content: null, disabled: true },
              ]}
            />
          </CardBody>
          <CardFooter>
            <Dropdown
              trigger="More actions"
              variant="outline"
              items={[
                { label: 'Edit', icon: PencilSquareIcon, onSelect: () => undefined },
                { separator: true },
                { label: 'Delete', icon: TrashIcon, tone: 'danger', onSelect: () => undefined },
              ]}
            />
          </CardFooter>
        </Card>
      </GallerySection>
      <GallerySection title="Loading and empty">
        <div className="flex items-center gap-4">
          <Spinner size="sm" />
          <Spinner />
          <Spinner size="lg" />
        </div>
        <Skeleton lines={3} />
        <Card>
          <EmptyState icon={InboxIcon} title="Nothing here yet" description="Records you create appear here." action={<Button>Create record</Button>} />
        </Card>
      </GallerySection>
    </>
  )
}

export function FormSamples() {
  const [search, setSearch] = useState('')
  const [choice, setChoice] = useState('email')
  const [enabled, setEnabled] = useState(true)
  const [view, setView] = useState('grid')
  // Both theme panels render this sample: each radio group needs its own name.
  const viewName = useId()
  return (
    <GallerySection title="Forms">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required hint="As shown to other users.">
          <Input placeholder="Jane Example" />
        </Field>
        <Field label="Email" error="Enter a valid email address.">
          <Input defaultValue="not-an-email" />
        </Field>
        <Field label="Department">
          <Select
            defaultValue=""
            options={[
              { value: '', label: 'Choose…' },
              { value: 'ops', label: 'Operations' },
              { value: 'fin', label: 'Finance' },
            ]}
          />
        </Field>
        <Field label="Start date">
          <DateInput />
        </Field>
        <Field label="Search records">
          <SearchInput value={search} onChange={setSearch} placeholder="Type to search" />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea rows={3} />
        </Field>
        <Checkbox label="Send a copy to me" description="A summary arrives by email." defaultChecked />
        <RadioGroup
          legend="Notify by"
          name="gallery-notify"
          orientation="horizontal"
          value={choice}
          onChange={setChoice}
          options={[
            { value: 'email', label: 'Email' },
            { value: 'none', label: 'Do not notify' },
          ]}
        />
        <OptionTiles
          className="sm:col-span-2"
          legend="Show records as"
          name={viewName}
          value={view}
          onChange={setView}
          options={[
            { value: 'grid', label: 'Cards', icon: Squares2X2Icon },
            { value: 'list', label: 'List', icon: ListBulletIcon },
            { value: 'table', label: 'Table', icon: TableCellsIcon },
          ]}
        />
        <Switch className="sm:col-span-2" label="Weekly digest" description="Takes effect immediately." checked={enabled} onChange={setEnabled} />
      </div>
    </GallerySection>
  )
}

type Sample = { id: number; name: string; amount: number; status: 'Open' | 'Closed' }

const SAMPLE_ROWS: Sample[] = [
  { id: 1, name: 'Alpha request', amount: 1200, status: 'Open' },
  { id: 2, name: 'Bravo request', amount: 300, status: 'Closed' },
  { id: 3, name: 'Charlie request', amount: 870, status: 'Open' },
]

const SAMPLE_COLUMNS: Column<Sample>[] = [
  { key: 'name', header: 'Name', rowHeader: true, sortable: true, sortValue: (row) => row.name, cell: (row) => row.name },
  { key: 'amount', header: 'Amount', sortable: true, sortValue: (row) => row.amount, cell: (row) => row.amount.toLocaleString() },
  {
    key: 'status',
    header: 'Status',
    cell: (row) => <Badge tone={row.status === 'Open' ? 'info' : 'neutral'}>{row.status}</Badge>,
  },
]

export function DataSamples() {
  const [page, setPage] = useState(2)
  return (
    <GallerySection title="Data">
      <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Requests', to: '/dev/ui' }, { label: 'Request 42' }]} />
      <DataTable
        caption="Sample requests"
        columns={SAMPLE_COLUMNS}
        rows={SAMPLE_ROWS}
        rowKey={(row) => row.id}
        defaultSort={{ key: 'name', direction: 'ascending' }}
        rowLabel={(row) => row.name}
        rowActions={(row) => [
          { label: `Edit ${row.name}`, icon: PencilSquareIcon, onSelect: () => undefined },
          { label: `Delete ${row.name}`, icon: TrashIcon, tone: 'danger', onSelect: () => undefined },
        ]}
      />
      <DataTable caption="Loading table" columns={SAMPLE_COLUMNS} rows={[]} rowKey={(row) => row.id} loading />
      <DataTable caption="Empty table" columns={SAMPLE_COLUMNS} rows={[]} rowKey={(row) => row.id} empty="No requests match." />
      <Pagination page={page} totalPages={5} total={123} itemLabel={{ one: 'request', other: 'requests' }} onPageChange={setPage} />
    </GallerySection>
  )
}
