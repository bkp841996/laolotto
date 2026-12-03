export default defineNuxtRouteMiddleware(async (to) => {
  const { loggedIn, user, fetch } = useUserSession()
  if (!loggedIn.value) await fetch()
  if (to.path === '/login') {
    if (loggedIn.value) return navigateTo('/')
    return
  }
  if (!loggedIn.value) return navigateTo('/login')
  // Admin-chosen password: nothing else works until the user sets their own.
  if (user.value?.mustChangePassword && to.path !== '/change-password') return navigateTo('/change-password')
  if (!user.value?.mustChangePassword && to.path === '/change-password') return navigateTo('/')
})
