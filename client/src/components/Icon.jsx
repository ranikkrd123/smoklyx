import {
    Activity, CircleAlert, TriangleAlert, Award, ChartColumn, Brain, Calendar, CalendarCheck, CalendarRange, Check,
    CircleCheck, Clock, Dna, Download, Eye, EyeOff, Flag, Flame, Gauge, Gift, Heart, HeartHandshake, HeartPulse,
    CircleHelp, House, Hourglass, Key, LayoutDashboard, LayoutGrid, LifeBuoy, Lightbulb, Lock, LogOut, MessageCircle,
    Moon, MousePointerClick, PenLine, ChartPie, CirclePlay, Plus, Shield, ShieldCheck, Smartphone, Snowflake,
    Sparkles, Target, Timer, Trash2, TrendingDown, TrendingUp, User, Users, Wallet, Wind, CirclePlus, CalendarDays,
    Bell, CloudOff, RefreshCw, Settings, Droplets, Minus, Share2, BookOpen, UserPlus, Copy, Sun, FileDown, X, Link2,
    GlassWater, Footprints, Gamepad2, ArrowLeft,
} from 'lucide-react';

// Icons are looked up by the short names the data and markup use.
const ICONS = {
    activity: Activity, 'alert-circle': CircleAlert, 'alert-triangle': TriangleAlert, award: Award,
    'bar-chart-3': ChartColumn, brain: Brain, calendar: Calendar, 'calendar-check': CalendarCheck,
    'calendar-range': CalendarRange, check: Check, 'check-circle': CircleCheck, clock: Clock, dna: Dna,
    download: Download, eye: Eye, 'eye-off': EyeOff, flag: Flag, flame: Flame, gauge: Gauge, gift: Gift,
    heart: Heart, 'heart-handshake': HeartHandshake, 'heart-pulse': HeartPulse, 'help-circle': CircleHelp,
    home: House, hourglass: Hourglass, key: Key, 'layout-dashboard': LayoutDashboard, 'layout-grid': LayoutGrid,
    'life-buoy': LifeBuoy, lightbulb: Lightbulb, lock: Lock, 'log-out': LogOut, 'message-circle': MessageCircle,
    moon: Moon, 'mouse-pointer-click': MousePointerClick, 'pen-line': PenLine, 'pie-chart': ChartPie,
    'play-circle': CirclePlay, plus: Plus, shield: Shield, 'shield-check': ShieldCheck, smartphone: Smartphone,
    snowflake: Snowflake, sparkles: Sparkles, target: Target, timer: Timer, 'trash-2': Trash2,
    'trending-down': TrendingDown, 'trending-up': TrendingUp, user: User, users: Users, wallet: Wallet, wind: Wind,
    'plus-circle': CirclePlus, 'calendar-days': CalendarDays, bell: Bell, 'cloud-off': CloudOff,
    'refresh-cw': RefreshCw, settings: Settings, droplets: Droplets, minus: Minus, share: Share2,
    'book-open': BookOpen, 'user-plus': UserPlus, copy: Copy, sun: Sun, 'file-down': FileDown, x: X, link: Link2,
    'glass-water': GlassWater, footprints: Footprints, gamepad: Gamepad2, 'arrow-left': ArrowLeft,
};

/** A decorative icon. Unknown names fall back to the badge icon rather than breaking the page. */
export default function Icon({ name, className, ...rest }) {
    const Cmp = ICONS[name] || Award;
    return <Cmp className={className} strokeWidth={2} aria-hidden="true" focusable="false" {...rest} />;
}
