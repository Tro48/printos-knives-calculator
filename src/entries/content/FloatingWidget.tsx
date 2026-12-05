import { useId, useState } from 'preact/hooks';
import type { CalculatorViewProps } from '../../features/calculator/CalculatorView';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { AppPanel } from '../AppPanel';
import { useWidgetPosition } from './useWidgetPosition';
import { resizeEdges } from './widgetGeometry';

const directions = [
  ['Влево', '←', -20, 0], ['Вверх', '↑', 0, -20], ['Вниз', '↓', 0, 20], ['Вправо', '→', 20, 0],
] as const;

const corners = [
  ['nw', '↖', 'Закрепить в левом верхнем углу'], ['ne', '↗', 'Закрепить в правом верхнем углу'],
  ['sw', '↙', 'Закрепить в левом нижнем углу'], ['se', '↘', 'Закрепить в правом нижнем углу'],
] as const;

export function FloatingWidget(props: CalculatorViewProps) {
  const [moving, setMoving] = useState(false);
  const {
    widget, position, size, pinned, collapsed, togglePin, toggleCollapsed,
    limits, move, dockCorner, changeSize, handlers, saveError,
  } = useWidgetPosition();
  const groupId = useId();
  const placement = { left: position.x, top: position.y };
  const pinLabel = pinned ? 'Открепить панель' : 'Закрепить панель';
  const toggleLabel = collapsed ? 'Развернуть панель' : 'Свернуть панель';
  const tools = <>
    <Button class={`icon-button${pinned ? ' button--active' : ''}`} variant="ghost" aria-label={pinLabel} title={pinLabel}
      aria-pressed={pinned} onClick={togglePin}><Icon name="pin" /></Button>
    <Button class="icon-button" variant="ghost" aria-label="Переместить панель" title="Переместить панель"
      aria-expanded={moving} aria-controls={moving ? groupId : undefined} onClick={() => setMoving(!moving)}><Icon name="move" /></Button>
    <Button class="icon-button" variant="ghost" aria-label={toggleLabel} title={toggleLabel}
      aria-expanded={!collapsed} onClick={() => { setMoving(false); void toggleCollapsed(); }}>
      <Icon name={collapsed ? 'expand' : 'collapse'} />
    </Button>
    {moving && <div class="move-controls" role="group" aria-label="Положение панели" id={groupId}>
      {corners.map(([corner, arrow, label]) => (
        <Button key={corner} class="icon-button" aria-label={label} title={label} onClick={() => dockCorner(corner)}>{arrow}</Button>
      ))}
      {directions.map(([name, arrow, dx, dy]) => (
        <Button key={name} class="icon-button" aria-label={name} title={name} onClick={() => move(dx, dy)}>{arrow}</Button>
      ))}
      {!collapsed && <div class="size-controls">
        {(['width', 'height'] as const).map((axis) => (
          <label key={axis}>{axis === 'width' ? 'Ширина' : 'Высота'}
            <input type="range" min={limits.min[axis]} max={limits.max[axis]} value={size[axis]}
              aria-valuetext={`${size[axis]} пикс.`}
              onInput={(event) => changeSize({ ...size, [axis]: event.currentTarget.valueAsNumber }, false)}
              onChange={(event) => changeSize({ ...size, [axis]: event.currentTarget.valueAsNumber }, true)} />
          </label>
        ))}
      </div>}
      <span role="status" class="sr-only">Положение панели: {position.x}, {position.y}.</span>
    </div>}
    {saveError && <p class="error" role="alert">Не удалось сохранить настройки панели. Повторите попытку.</p>}
  </>;
  return (
    <div ref={widget} class={`widget${collapsed ? ' widget--collapsed' : ''}${pinned ? ' widget--pinned' : ''}`}
      style={collapsed ? placement : { ...placement, ...size }} {...handlers}>
      <AppPanel {...props} preferredMode="calculator" headerTools={tools} collapsed={collapsed} />
      {!collapsed && resizeEdges.map((edge) => <div key={edge} data-resize={edge} aria-hidden="true" />)}
    </div>
  );
}
