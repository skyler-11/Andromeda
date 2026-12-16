import { ExclamationTriangleIcon, LockClosedIcon, MagnifyingGlassIcon, SparklesIcon, WrenchScrewdriverIcon } from '@heroicons/react/16/solid'
import { useState } from 'react'

import { ForbiddenPage, NotFoundPage, ServerErrorPage, ServiceUnavailablePage } from '@/platform/errors/ErrorPage.view'
import { ErrorScene } from '@/platform/errors/ErrorScene.view'
import { SCENE_KINDS } from '@/platform/errors/scenes'
import { AreaChart, BarChart, DonutChart, LineChart } from '@/platform/ui/charts/Charts.view'
import { Button } from '@/platform/ui/core/Button.view'
import { Card, CardBody } from '@/platform/ui/core/Card.view'
import { Modal } from '@/platform/ui/core/Modal.view'
import { Tabs } from '@/platform/ui/core/Tabs.view'
import { useConfirm } from '@/platform/ui/feedback/confirm.hook'
import { SessionExpiryWarning } from '@/platform/ui/feedback/SessionExpiryWarning.view'
import { useToast } from '@/platform/ui/feedback/toast.hook'
import { Field } from '@/platform/ui/forms/Field.view'
import { Input } from '@/platform/ui/forms/Input.view'

import { GallerySection } from './samples.view'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const SERIES = [
  { name: 'Submitted', data: [12, 19, 15, 22, 28, 24] },
  { name: 'Approved', data: [9, 14, 13, 18, 21, 20] },
]

export function OverlaySamples() {
  const toast = useToast()
  const confirm = useConfirm()
  const [modalOpen, setModalOpen] = useState(false)
  const [warningOpen, setWarningOpen] = useState(false)
  const [answer, setAnswer] = useState<string>()

  async function askConfirm() {
    const confirmed = await confirm({
      title: 'Delete this record?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    setAnswer(confirmed ? 'Confirmed' : 'Cancelled')
  }

  return (
    <GallerySection title="Overlays and notifications (follow the page theme)">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => toast.success('Saved successfully.')}>
          Success toast
        </Button>
        <Button variant="outline" onClick={() => toast.info('A new version is available.')}>
          Info toast
        </Button>
        <Button variant="outline" onClick={() => toast.error('The server could not be reached.')}>
          Error toast
        </Button>
        <Button variant="outline" onClick={() => setModalOpen(true)}>
          Open modal
        </Button>
        <Button variant="outline" onClick={() => void askConfirm()}>
          Confirm dialog
        </Button>
        <Button variant="outline" onClick={() => setWarningOpen(true)}>
          Session warning
        </Button>
        {answer && <span role="status">{answer}</span>}
      </div>
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Edit record"
        description="Changes are saved when you press Save."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>Save</Button>
          </>
        }
      >
        <Field label="Title">
          <Input defaultValue="Example" />
        </Field>
      </Modal>
      <SessionExpiryWarning
        open={warningOpen}
        secondsLeft={95}
        onStayIn={() => setWarningOpen(false)}
        onSignOut={() => setWarningOpen(false)}
      />
    </GallerySection>
  )
}

export function ChartSamples() {
  return (
    <GallerySection title="Charts (lazy-loaded; follow the page theme)">
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          <LineChart key="line" title="Requests per month (line)" series={SERIES} categories={MONTHS} />,
          <BarChart key="bar" title="Requests per month (bar)" series={SERIES} categories={MONTHS} />,
          <AreaChart key="area" title="Requests per month (area)" series={SERIES} categories={MONTHS} />,
          <DonutChart key="donut" title="Requests by status" series={[44, 21, 9]} labels={['Approved', 'Pending', 'Rejected']} />,
        ].map((chart) => (
          <Card key={chart.key}>
            <CardBody>{chart}</CardBody>
          </Card>
        ))}
      </div>
    </GallerySection>
  )
}

export function ErrorPageSamples() {
  return (
    <GallerySection title="Error pages">
      <Card>
        <CardBody>
          <Tabs
            label="Error pages"
            tabs={[
              { id: '404', label: '404', icon: MagnifyingGlassIcon, content: <NotFoundPage /> },
              { id: '403', label: '403', icon: LockClosedIcon, content: <ForbiddenPage /> },
              { id: '500', label: '500', icon: ExclamationTriangleIcon, content: <ServerErrorPage onRetry={() => undefined} /> },
              { id: '503', label: '503', icon: WrenchScrewdriverIcon, content: <ServiceUnavailablePage onRetry={() => undefined} /> },
              {
                id: 'scenes',
                label: 'Scenes',
                icon: SparklesIcon,
                content: (
                  <ul className="grid gap-6 py-6 sm:grid-cols-2 lg:grid-cols-3">
                    {SCENE_KINDS.map((kind) => (
                      <li key={kind} className="flex flex-col items-center gap-2">
                        <ErrorScene kind={kind} />
                        <code className="text-sm text-fg-muted">{kind}</code>
                      </li>
                    ))}
                  </ul>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
    </GallerySection>
  )
}
