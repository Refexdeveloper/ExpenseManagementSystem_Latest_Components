/** Theme only — no sample amounts. Live totals come from workflow APIs. */
import {
    expenseDailyAllowanceIcon,
    expenseFoodClaimIcon,
    expenseLocalConveyanceIcon,
} from '../../../expense_icons/index.js'
import { titleCase } from '../lib/kfValues.js'

const THEMES = {
    orange: {
        colorFrom: '#fffbeb',
        colorTo: '#fef3c7',
        borderColor: 'rgba(251, 140, 0, 0.22)',
        bgAccent: 'rgba(251, 140, 0, 0.1)',
        textColor: '#b86200',
        titleColor: '#b86200',
        descColor: 'rgba(184, 98, 0, 0.62)',
        iconBg: 'rgba(251, 140, 0, 0.14)',
        iconColor: '#FB8C00',
        accentVar: '#FB8C00',
        glow: 'rgba(251,140,0,0.45)',
    },
    green: {
        colorFrom: '#ecf8f0',
        colorTo: '#e8f5e9',
        borderColor: 'rgba(67, 160, 71, 0.2)',
        bgAccent: 'rgba(67, 160, 71, 0.1)',
        textColor: '#2e7d32',
        titleColor: '#2e7d32',
        descColor: 'rgba(46, 125, 50, 0.62)',
        iconBg: 'rgba(67, 160, 71, 0.14)',
        iconColor: '#43A047',
        accentVar: '#43A047',
        glow: 'rgba(67,160,71,0.45)',
    },
    blue: {
        colorFrom: '#f0f7ff',
        colorTo: '#e3f2fd',
        borderColor: 'rgba(30, 136, 229, 0.22)',
        bgAccent: 'rgba(30, 136, 229, 0.1)',
        textColor: '#1565c0',
        titleColor: '#1565c0',
        descColor: 'rgba(21, 101, 192, 0.62)',
        iconBg: 'rgba(30, 136, 229, 0.14)',
        iconColor: '#1E88E5',
        accentVar: '#1E88E5',
        glow: 'rgba(30,136,229,0.45)',
    },
    violet: {
        colorFrom: '#f5f3ff',
        colorTo: '#ede9fe',
        borderColor: 'rgba(124, 58, 237, 0.2)',
        bgAccent: 'rgba(124, 58, 237, 0.1)',
        textColor: '#6d28d9',
        titleColor: '#6d28d9',
        descColor: 'rgba(109, 40, 217, 0.62)',
        iconBg: 'rgba(124, 58, 237, 0.14)',
        iconColor: '#7C3AED',
        accentVar: '#7C3AED',
        glow: 'rgba(124,58,237,0.45)',
    },
    teal: {
        colorFrom: '#effcf9',
        colorTo: '#ccfbf1',
        borderColor: 'rgba(13, 148, 136, 0.2)',
        bgAccent: 'rgba(13, 148, 136, 0.1)',
        textColor: '#0f766e',
        titleColor: '#0f766e',
        descColor: 'rgba(15, 118, 110, 0.62)',
        iconBg: 'rgba(13, 148, 136, 0.14)',
        iconColor: '#0D9488',
        accentVar: '#0D9488',
        glow: 'rgba(13,148,136,0.45)',
    },
    slate: {
        colorFrom: '#f8fafc',
        colorTo: '#f1f5f9',
        borderColor: 'rgba(71, 85, 105, 0.2)',
        bgAccent: 'rgba(71, 85, 105, 0.1)',
        textColor: '#334155',
        titleColor: '#334155',
        descColor: 'rgba(51, 65, 85, 0.62)',
        iconBg: 'rgba(71, 85, 105, 0.14)',
        iconColor: '#475569',
        accentVar: '#475569',
        glow: 'rgba(71,85,105,0.45)',
    },
}

/**
 * `match` decides which option labels from Kissflow belong to a type.
 * `pinned` types are the categories shown on the dashboard (cards and MIS chips);
 * the rest only give known options a clean label.
 */
export const EXPENSE_TYPES = [
    {
        key: 'site',
        type: 'Site Expense',
        short: 'Site',
        icon: 'ri-building-2-line',
        theme: 'teal',
        pinned: true,
        description: 'Site and project expenses raised by RMC teams',
        match: (t) => t.includes('site'),
    },
    {
        key: 'food',
        type: 'Food Claim',
        short: 'Food',
        icon: 'ri-restaurant-2-line',
        iconSrc: expenseFoodClaimIcon,
        theme: 'green',
        pinned: true,
        description: 'Meal expenses incurred during official duties',
        match: (t) => t.includes('food') || t.includes('meal'),
    },
    {
        key: 'local',
        type: 'Local Conveyance',
        short: 'Local',
        icon: 'ri-taxi-line',
        iconSrc: expenseLocalConveyanceIcon,
        theme: 'blue',
        pinned: true,
        description: 'Local travel within city for official work',
        match: (t) => t.includes('local') || t.includes('conveyance') || t.includes('taxi') || t.includes('cab'),
    },
    {
        key: 'allowance',
        type: 'Daily Allowance',
        short: 'Allowance',
        icon: 'ri-sun-line',
        iconSrc: expenseDailyAllowanceIcon,
        theme: 'orange',
        description: 'Per diem allowance for official travel days',
        match: (t) => t.includes('daily') || t.includes('allowance') || t.includes('per diem') || t.includes('perdiem'),
    },
    {
        key: 'travel',
        type: 'Travel',
        short: 'Travel',
        icon: 'ri-train-line',
        theme: 'violet',
        description: 'Outstation travel tickets and fares',
        match: (t) => t.includes('travel') || t.includes('ticket') || t.includes('fare'),
    },
    {
        key: 'accommodation',
        type: 'Accommodation',
        short: 'Stay',
        icon: 'ri-hotel-bed-line',
        theme: 'slate',
        description: 'Hotel and stay expenses',
        match: (t) => t.includes('accom') || t.includes('hotel') || t.includes('stay') || t.includes('lodg'),
    },
]

export const ADVANCE_TYPES = [
    {
        key: 'standard',
        type: 'Standard Advance',
        short: 'Standard',
        icon: 'ri-wallet-3-line',
        theme: 'blue',
        description: 'Regular advance against upcoming expenses',
        // Kissflow option is spelled "Standared".
        match: (t) => t.includes('standar'),
    },
    {
        key: 'local',
        type: 'Local Advance',
        short: 'Local',
        icon: 'ri-map-pin-line',
        theme: 'green',
        pinned: true,
        description: 'Advance for local site work',
        match: (t) => t.includes('local'),
    },
    {
        key: 'onsite',
        type: 'Onsite Expense',
        short: 'Onsite',
        icon: 'ri-building-2-line',
        theme: 'teal',
        description: 'Advance for onsite expenses',
        match: (t) => t.includes('onsite') || t.includes('on site'),
    },
    {
        key: 'project',
        type: 'Project Advance',
        short: 'Project',
        icon: 'ri-briefcase-4-line',
        theme: 'violet',
        pinned: true,
        description: 'Advance against project activity',
        match: (t) => t.includes('project'),
    },
]

const OTHER_KEY_PREFIX = 'other:'

/** Option label → catalogue key; unknown labels get a stable `other:<label>` key. */
export function resolveTypeKey(catalogue, label) {
    const t = String(label || '').trim().toLowerCase().replace(/[_-]+/g, ' ')
    if (!t) return ''
    const hit = catalogue.find((c) => c.match(t))
    return hit ? hit.key : `${OTHER_KEY_PREFIX}${t}`
}

/** Display label for a type key (catalogue name, or the original option text). */
export function typeLabelFor(catalogue, key) {
    const hit = catalogue.find((c) => c.key === key)
    if (hit) return hit.type
    return key.startsWith(OTHER_KEY_PREFIX) ? titleCase(key.slice(OTHER_KEY_PREFIX.length)) : ''
}

function themed(def) {
    const theme = THEMES[def.theme] || THEMES.slate
    return { ...theme, ...def }
}

/** Categories shown on cards and MIS chips: the pinned types, in catalogue order. */
export function buildTypeDefs(catalogue) {
    return catalogue.filter((c) => c.pinned).map(themed)
}

