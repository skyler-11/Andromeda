import type { HelpSource } from '@/platform/help/help.search'

import { REQUESTS_HELP } from './requests/requests.help'

/**
 * Help pages contributed by this app's features, kept in each feature's folder so they are deleted
 * with it. Imported only by the help route, so the Markdown is not in the first download.
 */
export const FEATURE_HELP: HelpSource[] = [REQUESTS_HELP]
