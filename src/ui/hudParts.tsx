import type { ReactNode } from 'react';
import { ATTRIBUTES, type AttributeId } from '../game/characters/attributes';
import { SKILLS, type SkillId } from '../game/characters/stats';
import type { SupplyKey } from '../game/world/supplies';
import { HUD_PATH } from './hudAssets';

export function Icon({ name, label }: { name: string; label?: string }) {
  return <img className="hud-icon" src={`${HUD_PATH}${name}.png`} alt={label ?? ''} aria-hidden={label ? undefined : true} />;
}

/** Só o ícone de um atributo. */
export const AttributeIcon = ({ id }: { id: AttributeId }) => <Icon name={`atributo-${id}`} />;

/** Nome do atributo com o ícone dele na frente. */
export function AttributeName({ id, className = '' }: { id: AttributeId; className?: string }) {
  return (
    <span className={`attr-name ${className}`}>
      <Icon name={`atributo-${id}`} />
      {ATTRIBUTES.find((a) => a.id === id)!.label}
    </span>
  );
}

/** Atributos que influenciam uma perícia: o principal aceso e o secundário apagado. */
export function SkillAttributes({ id }: { id: SkillId }) {
  const { main, second } = SKILLS.find((s) => s.id === id)!;
  const label = (a: AttributeId) => ATTRIBUTES.find((x) => x.id === a)!.label;
  return (
    <span className="skill-attrs" role="img" aria-label={`${label(main)} (principal) e ${label(second)}`} title={`${label(main)} (principal, conta em dobro) e ${label(second)}`}>
      <Icon name={`atributo-${main}`} />
      <Icon name={`atributo-${second}`} />
    </span>
  );
}

/** Botão de chapa de metal; `pressed` deixa afundado (opção escolhida). */
export function HudButton(props: {
  onClick: () => void;
  icon?: string;
  title: string;
  pressed?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      className={`hud-button${props.pressed ? ' pressed' : ''}${props.className ? ` ${props.className}` : ''}`}
      onClick={props.onClick}
      title={props.title}
      aria-label={props.children ? undefined : props.title}
      aria-pressed={props.pressed}
      disabled={props.disabled}
    >
      {props.icon && <Icon name={props.icon} />}
      {props.children && <span>{props.children}</span>}
    </button>
  );
}

const kg = (n: number) => `${Math.ceil(n)} kg`;
const calorias = (n: number) => `${Math.ceil(n).toLocaleString('pt-BR')} kcal`;
const litros = (n: number) => `${Math.ceil(n)} L`;

/** Recursos do painel: ícone, nome e unidade. */
/** O que o excesso de peso faz com a caravana. */
export const slowText = (pace: number): string => (pace > 0 ? `Peso demais: ${Math.max(1, Math.round((1 - pace) * 100))}% mais lenta` : 'Peso demais para andar');

export const RESOURCES: { key: SupplyKey; icon: string; name: string; fmt: (n: number) => string }[] = [
  { key: 'water', icon: 'agua', name: 'Água', fmt: litros },
  { key: 'food', icon: 'comida', name: 'Comida', fmt: calorias },
  { key: 'hay', icon: 'feno', name: 'Feno', fmt: kg },
  { key: 'medicine', icon: 'remedio', name: 'Remédios', fmt: (n) => `${Math.floor(n)}` },
  { key: 'fuel', icon: 'combustivel', name: 'Combustível', fmt: litros },
  { key: 'electricity', icon: 'eletricidade', name: 'Eletricidade', fmt: (n) => `${Math.floor(n)} kWh` },
];
