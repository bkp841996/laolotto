export const useRole = () => {
  const { user } = useUserSession()
  return { isAdmin: computed(() => user.value?.role === 'admin') }
}
