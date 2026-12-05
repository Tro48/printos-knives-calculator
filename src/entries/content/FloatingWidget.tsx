import { useId, useState } from 'preact/hooks';
import type { CalculatorViewProps } from '../../features/calculator/CalculatorView';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { AppPanel } from '../AppPanel';
import { useWidgetPosition } from './useWidgetPosition';

const directions = [
  ['Влево', '←', -20, 0], ['Вверх', '↑', 0, -20], ['Вниз', '↓', 0, 20], ['Вправо', '→', 20, 0],
] as const;

export function FloatingWidget(props: CalculatorViewProps) {
  const [collapsed, setCollapsed] = useSyncedStorage('widgetCollapsed');
  const [moving, setMoving] = useState(false);
  const { widget, position, move, handlers } = useWidgetPosition();
  const groupId = useId();
  const toggleLabel = collapsed ? 'Развернуть панель' : 'Свернуть панель';
  const tools = <>
    <Button class="icon-button" variant="ghost" aria-label="Переместить панель" title="Переместить панель"
      aria-expanded={moving} aria-controls={moving ? groupId : undefined} onClick={() => setMoving(!moving)}><Icon name="move" /></Button>
    <Button class="icon-button" variant="ghost" aria-label={toggleLabel} title={toggleLabel}
      aria-expanded={!collapsed} onClick={() => { setMoving(false); void setCollapsed(!collapsed); }}>
      <Icon name={collapsed ? 'expand' : 'collapse'} />
    </Button>
    {moving && <div class="move-controls" role="group" aria-label="Положение панели" id={groupId}>
      {directions.map(([name, arrow, dx, dy]) => (
        <Button key={name} class="icon-button" aria-label={name} title={name} onClick={() => move(dx, dy)}>{arrow}</Button>
      ))}
      <span role="status" class="sr-only">Положение панели: {position.x}, {position.y}.</span>
    </div>}
  </>;
  return (
    <div ref={widget} class={`widget${collapsed ? ' widget--collapsed' : ''}`}
      style={{ left: position.x, top: position.y }} {...handlers}>
      <AppPanel {...props} headerTools={tools} collapsed={collapsed} />
    </div>
  );
}
