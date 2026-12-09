import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "../../lib/utils"

interface TabsTransitionState {
  displayedValue: string | undefined
  isExiting: boolean
}

const TabsTransitionContext = React.createContext<TabsTransitionState | null>(null)

const TAB_EXIT_DURATION_MS = 115

const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(({ value, defaultValue, onValueChange, children, ...props }, ref) => {
  const isControlled = value !== undefined
  const [uncontrolledValue, setUncontrolledValue] = React.useState<string | undefined>(defaultValue)
  const activeValue = isControlled ? value : uncontrolledValue

  const [displayedValue, setDisplayedValue] = React.useState<string | undefined>(activeValue)
  const [isExiting, setIsExiting] = React.useState(false)

  const handleValueChange = React.useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setUncontrolledValue(nextValue)
      }
      onValueChange?.(nextValue)
    },
    [isControlled, onValueChange]
  )

  React.useEffect(() => {
    if (activeValue === displayedValue) {
      setIsExiting(false)
      return
    }

    if (displayedValue === undefined) {
      setDisplayedValue(activeValue)
      setIsExiting(false)
      return
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (prefersReducedMotion) {
      setDisplayedValue(activeValue)
      setIsExiting(false)
      return
    }

    setIsExiting(true)
    const timer = window.setTimeout(() => {
      setDisplayedValue(activeValue)
      setIsExiting(false)
    }, TAB_EXIT_DURATION_MS)

    return () => window.clearTimeout(timer)
  }, [activeValue, displayedValue])

  const contextValue = React.useMemo(
    () => ({ displayedValue, isExiting }),
    [displayedValue, isExiting]
  )

  return (
    <TabsTransitionContext.Provider value={contextValue}>
      <TabsPrimitive.Root
        ref={ref}
        value={isControlled ? value : uncontrolledValue}
        defaultValue={defaultValue}
        onValueChange={handleValueChange}
        {...props}
      >
        {children}
      </TabsPrimitive.Root>
    </TabsTransitionContext.Provider>
  )
})
Tabs.displayName = TabsPrimitive.Root.displayName

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => {
  const internalRef = React.useRef<HTMLDivElement | null>(null)
  const [indicatorClip, setIndicatorClip] = React.useState<string | null>(null)
  const isUnderline = className?.includes("bg-transparent")

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      internalRef.current = node
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  React.useLayoutEffect(() => {
    const container = internalRef.current
    if (!container || isUnderline) {
      setIndicatorClip(null)
      return
    }

    const updateClip = () => {
      const active = container.querySelector<HTMLElement>('[data-state="active"]')
      if (!active) {
        setIndicatorClip(null)
        return
      }
      const cRect = container.getBoundingClientRect()
      const aRect = active.getBoundingClientRect()
      if (cRect.width === 0 || aRect.width === 0) return

      const top = Math.max(0, aRect.top - cRect.top)
      const left = Math.max(0, aRect.left - cRect.left)
      const right = Math.max(0, cRect.right - aRect.right)
      const bottom = Math.max(0, cRect.bottom - aRect.bottom)
      setIndicatorClip(`inset(${top}px ${right}px ${bottom}px ${left}px round 9px)`)
    }

    updateClip()

    const observer = new MutationObserver(updateClip)
    observer.observe(container, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-state"],
    })

    const resizeObserver = new ResizeObserver(updateClip)
    resizeObserver.observe(container)

    return () => {
      observer.disconnect()
      resizeObserver.disconnect()
    }
  }, [isUnderline])

  return (
    <TabsPrimitive.List
      ref={setRefs}
      className={cn(
        "relative inline-flex items-center justify-center glass-trough text-slate-600",
        className
      )}
      {...props}
    >
      {!isUnderline && indicatorClip && (
        <span
          aria-hidden="true"
          style={{ clipPath: indicatorClip }}
          className="pointer-events-none absolute inset-0 apple-segmented-active-copy z-0"
        />
      )}
      {props.children}
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "relative z-10 inline-flex items-center justify-center whitespace-nowrap rounded-[9px] min-h-[34px] px-4 py-1.5 text-xs font-semibold ring-offset-background transition-[transform,color] duration-[250ms] ease-[var(--ease-in-out)] active:scale-[0.97] active:duration-[160ms] active:ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 text-slate-600 data-[state=active]:text-slate-900 [@media(hover:hover)_and_(pointer:fine)]:hover:text-slate-900 cursor-pointer select-none",
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, value, forceMount, ...props }, ref) => {
  const transition = React.useContext(TabsTransitionContext)

  if (transition && !forceMount) {
    const isDisplayed = transition.displayedValue === value
    if (!isDisplayed) {
      return null
    }

    return (
      <TabsPrimitive.Content
        ref={ref}
        value={value}
        forceMount
        data-exiting={transition.isExiting ? "true" : undefined}
        className={cn(
          "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 app-tab-panel",
          className
        )}
        {...props}
      />
    )
  }

  return (
    <TabsPrimitive.Content
      ref={ref}
      value={value}
      forceMount={forceMount}
      className={cn(
        "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 app-tab-panel",
        className
      )}
      {...props}
    />
  )
})
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
