export type Radio69ScheduleWidgetProps = {
  showName: string;
  dayLabel: string;
  timeLabel: string;
};

// Non-Android fallback keeps web previews and other platform bundles buildable.
const Radio69ScheduleWidget = {
  updateSnapshot: (_props: Radio69ScheduleWidgetProps) => undefined,
};

export default Radio69ScheduleWidget;
