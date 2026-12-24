// Компаньоны: маленькие спутники, которые летают за героем и дают пассивный бонус в походе.
// Покупаются за кристаллы 💎 (отдельная валюта, её дают за боссов и победы).
import type { Player } from './types';

export interface Companion {
  id: string;
  name: string;
  desc: string;
  price: number; // в кристаллах
  apply: (p: Player) => void;
}

export const COMPANIONS: Companion[] = [
  { id: 'wisp', name: 'Огонёк', desc: '+15% к урону', price: 8,
    apply: (p) => { p.mods.dmg *= 1.15; } },
  { id: 'golem', name: 'Каменный страж', desc: '+2 брони, она восстанавливается быстрее', price: 12,
    apply: (p) => { p.maxArmor += 2; p.armor = p.maxArmor; p.mods.armorRegen *= 1.3; } },
  { id: 'owl', name: 'Сова', desc: '+50% радиус сбора добычи и +8% крит', price: 10,
    apply: (p) => { p.mods.magnet *= 1.5; p.mods.crit += 0.08; } },
];

export const COMPANION_BY_ID: Record<string, Companion> = Object.fromEntries(COMPANIONS.map((c) => [c.id, c]));
