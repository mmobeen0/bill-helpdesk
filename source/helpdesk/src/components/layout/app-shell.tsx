import {
  FileSpreadsheet,
  Files,
  LayoutGrid,
  Moon,
  Sparkles,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { RecentBills } from '@/components/layout/recent-bills'
import { Backdrop } from '@/components/effects/backdrop'
import { Cursor } from '@/components/effects/cursor'
import { useGlassSheen } from '@/components/effects/use-glass-sheen'
import { useSmoothScroll } from '@/components/effects/use-smooth-scroll'
import { Logo } from '@/components/shared/logo'
import { useHealth } from '@/hooks/use-cases'
import { cn } from '@/lib/utils'
import { useThemeStore } from '@/store/theme'

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Overview', icon: LayoutGrid },
  { to: '/cases', label: 'Bills', icon: Files },
  { to: '/export', label: 'Export', icon: FileSpreadsheet },
]

const ITEM =
  'flex items-center gap-3 rounded-2xl text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring'

const Navigation = ({ compact }: { compact?: boolean }) => (
  <>
    {NAV.map(({ to, label, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        end={to === '/'}
        title={label}
        className={({ isActive }) =>
          cn(
            ITEM,
            compact
              ? 'flex-1 flex-col gap-1 py-2 text-xs'
              : 'justify-center px-3 py-2.5 xl:justify-start',
            isActive
              ? 'bg-popover text-primary shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )
        }
      >
        <Icon className="size-[18px] shrink-0" />
        <span className={compact ? undefined : 'max-xl:sr-only'}>{label}</span>
      </NavLink>
    ))}
  </>
)

const ServerStatus = () => {
  const { data, isError } = useHealth()
  const [color, label] = isError
    ? ['bg-destructive', 'Server offline']
    : !data
      ? ['bg-muted-foreground', 'Connecting…']
      : !data.api_key_present
        ? ['bg-destructive', 'API key missing']
        : !data.ocr_loaded
          ? ['bg-warning', 'Loading OCR…']
          : ['bg-success', 'System ready']
  return (
    <div
      className="flex items-center justify-center gap-3 px-3 xl:justify-start"
      title={label}
    >
      <span className={cn('size-2 shrink-0 rounded-full', color)} />
      <span className="min-w-0 text-xs max-xl:sr-only">
        <span className="block font-medium">{label}</span>
        {data && (
          <span className="block text-muted-foreground">
            {data.requests_left_today} requests left today
          </span>
        )}
      </span>
    </div>
  )
}

export const AppShell = () => {
  const theme = useThemeStore((state) => state.theme)
  const toggle = useThemeStore((state) => state.toggle)
  const effects = useThemeStore((state) => state.effects)
  const toggleEffects = useThemeStore((state) => state.toggleEffects)
  const next = theme === 'dark' ? 'light' : 'dark'
  useGlassSheen()
  useSmoothScroll()
  const ThemeIcon = theme === 'dark' ? Sun : Moon

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.style.colorScheme = theme
  }, [theme])

  return (
    <div className="min-h-svh md:pl-24 xl:pl-66">
      <Backdrop />
      <Cursor />
      <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-18 flex-col gap-1 rounded-[28px] p-3 md:flex xl:w-60">
        <Link
          to="/"
          className="mb-6 flex items-center justify-center gap-3 pt-1 xl:justify-start xl:px-2"
          aria-label="Bill Helpdesk, go to overview"
        >
          <Logo className="size-9" />
          <span className="font-semibold tracking-tight max-xl:hidden">Bill Helpdesk</span>
        </Link>
        <nav className="flex flex-col gap-1">
          <Navigation />
        </nav>
        <RecentBills />
        <div className="mt-auto space-y-2 pt-3">
          <ServerStatus />
          <button
            type="button"
            onClick={toggleEffects}
            aria-pressed={effects}
            title="Motion effects"
            className={cn(
              ITEM,
              'w-full justify-center px-3 py-2.5 text-muted-foreground hover:bg-muted hover:text-foreground xl:justify-start',
            )}
          >
            <Sparkles className={cn('size-[18px]', effects && 'text-primary')} />
            <span className="max-xl:sr-only">Effects {effects ? 'on' : 'off'}</span>
          </button>
          <button
            type="button"
            onClick={toggle}
            className={cn(
              ITEM,
              'w-full justify-center px-3 py-2.5 text-muted-foreground hover:bg-muted hover:text-foreground xl:justify-start',
            )}
          >
            <ThemeIcon className="size-[18px]" />
            <span className="max-xl:sr-only">Switch to {next} theme</span>
          </button>
        </div>
      </aside>

      <nav className="glass fixed inset-x-3 bottom-3 z-30 flex gap-1 rounded-3xl p-1.5 md:hidden">
        <Navigation compact />
        <button
          type="button"
          onClick={toggle}
          className={cn(ITEM, 'flex-1 flex-col gap-1 py-2 text-xs text-muted-foreground')}
        >
          <ThemeIcon className="size-[18px]" />
          Theme
        </button>
      </nav>

      <main className="mx-auto max-w-[1500px] p-3 pb-24 md:pb-3 lg:pr-4">
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  )
}
