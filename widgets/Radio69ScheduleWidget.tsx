import type { Radio69ScheduleWidgetProps } from './Radio69ScheduleWidget.types';

// iOS és web számára biztonságos tartalék. Ebben a fejlesztési körben
// a főképernyős widget kizárólag Androidon van bekapcsolva.
const Radio69ScheduleWidget = {
  updateSnapshot(_props: Radio69ScheduleWidgetProps): void {
    // No-op on platforms without the Android widget implementation.
  },
};

export default Radio69ScheduleWidget;
