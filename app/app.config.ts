// Brand colors stay dark (e.g. #004dff) in both color modes, but Nuxt UI pairs
// solid fills with `text-inverted`, which turns dark in dark mode. Force white text
// on the dark fills. Warning is excluded: it is bright yellow in dark mode.
const darkFills = ['primary', 'secondary', 'success', 'info', 'error'] as const

export default defineAppConfig({
  ui: {
    button: {
      compoundVariants: darkFills.map(color => ({ color, variant: 'solid' as const, class: 'text-white' }))
    },
    badge: {
      compoundVariants: darkFills.map(color => ({ color, variant: 'solid' as const, class: 'text-white' }))
    },
    tabs: {
      compoundVariants: darkFills.map(color => ({ color, variant: 'pill' as const, class: { trigger: 'data-[state=active]:text-white' } }))
    }
  }
})
