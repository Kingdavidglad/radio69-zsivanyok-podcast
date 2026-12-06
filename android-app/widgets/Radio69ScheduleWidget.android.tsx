import { Column, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  fillMaxSize,
  paddingAll,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

export type Radio69ScheduleWidgetProps = {
  showName: string;
  dayLabel: string;
  timeLabel: string;
};

const Radio69ScheduleWidget = (props: Radio69ScheduleWidgetProps) => {
  'widget';

  return (
    <Column
      verticalArrangement={{ spacedBy: 7 }}
      modifiers={[fillMaxSize(), background('#090912'), paddingAll(14)]}
    >
      <Text color="#B58AFF">RÁDIÓ69 · KÖVETKEZŐ MŰSOR</Text>
      <Text color="#FFFFFF">{props.showName}</Text>
      <Text color="#62E9F1">{props.dayLabel} · {props.timeLabel}</Text>
      <Text color="#A8A6BD">Nyisd meg az alkalmazást a hallgatáshoz</Text>
    </Column>
  );
};

export default createWidget('Radio69ScheduleWidget', Radio69ScheduleWidget, {
  showName: 'Rádió69',
  dayLabel: 'Műsorrend',
  timeLabel: 'Nyisd meg az alkalmazást',
});
