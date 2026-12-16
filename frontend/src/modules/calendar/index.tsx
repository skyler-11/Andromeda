import { CalendarDaysIcon } from '@heroicons/react/24/outline'
import type { FrontendModule } from '@/platform/registry/registry'

import { CalendarRoute } from './CalendarRoute.view'
import { CALENDAR_TEXT } from './calendar.messages'

export const calendarModule: FrontendModule = {
  name: 'calendar',
  nav: [{ label: CALENDAR_TEXT.nav, path: '/calendar', icon: CalendarDaysIcon, description: CALENDAR_TEXT.description }],
  routes: [{ path: 'calendar', element: <CalendarRoute /> }],
}
