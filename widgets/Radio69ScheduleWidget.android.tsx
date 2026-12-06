import { Column, Row, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';
import type { Radio69ScheduleWidgetProps } from './Radio69ScheduleWidget.types';

const Radio69ScheduleWidget = (props: Radio69ScheduleWidgetProps) => {
  'widget';

  return (
    <Column
      verticalArrangement={{ spacedBy: 8 }}
      modifiers={[fillMaxSize(), background('#090912'), paddingAll(14)]}
    >
      <Row horizontalArrangement="spaceBetween" verticalAlignment="center">
        <Text color="#B58AFF" style={{ fontSize: 12, fontWeight: '900' }}>RÁDIÓ69</Text>
        <Text color="#62E9F1" style={{ fontSize: 9, fontWeight: '800' }}>HETI MŰSORREND</Text>
      </Row>

      <Column verticalArrangement={{ spacedBy: 2 }}>
        <Text color="#62E9F1" style={{ fontSize: 9, fontWeight: '900' }}>MOST</Text>
        <Text color="#F7F6FC" maxLines={1} style={{ fontSize: 15, fontWeight: '800' }}>
          {props.currentTitle}
        </Text>
        <Text color="#A8A6BD" maxLines={1} style={{ fontSize: 10 }}>
          {props.currentSubtitle}
        </Text>
      </Column>

      <Column verticalArrangement={{ spacedBy: 2 }}>
        <Text color="#F35CAE" style={{ fontSize: 9, fontWeight: '900' }}>KÖVETKEZIK</Text>
        <Text color="#F7F6FC" maxLines={1} style={{ fontSize: 13, fontWeight: '800' }}>
          {props.nextTitle}
        </Text>
        <Text color="#A8A6BD" maxLines={1} style={{ fontSize: 10 }}>
          {props.nextSubtitle}
        </Text>
      </Column>

      <Text color="#77758E" style={{ fontSize: 8, fontWeight: '700' }}>{props.updatedLabel}</Text>
    </Column>
  );
};

export default createWidget('Radio69ScheduleWidget', Radio69ScheduleWidget, {
  currentTitle: 'Műsoradatok betöltése',
  currentSubtitle: 'Nyisd meg a Rádió69 alkalmazást',
  nextTitle: 'Rádió69',
  nextSubtitle: 'Az aktuális és következő műsor',
  updatedLabel: 'RÁDIÓ69 × ZSIVÁNYOK',
});
