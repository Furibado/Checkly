import { AppBar, Box, Button, Container, Toolbar, Typography } from '@mui/material'
import { Link, NavLink } from 'react-router'
import type { User } from './api'

const studentNavigation = [
  { label: 'Задания', path: '/assignments' },
  { label: 'Проверки', path: '/reviews' },
  { label: 'Мои проверки', path: '/my-reviews' },
  { label: 'Результаты моих работ', path: '/results' },
]

const teacherNavigation = [
  { label: 'Мои задания', path: '/teacher/assignments' },
  { label: 'Проверенные работы', path: '/teacher/reviews' },
]

export default function AppHeader({ user, onLogout, signingOut }: {
  user: User | null
  onLogout: () => void
  signingOut: boolean
}) {
  const links = user ? (user.role === 'teacher' ? teacherNavigation : studentNavigation) : []
  return (
    <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Container maxWidth="lg">
        <Toolbar disableGutters sx={{
          py: 1.25,
          gap: { xs: 1, md: 2 },
          flexWrap: 'wrap',
          justifyContent: user ? 'space-between' : 'center',
        }}>
          <Typography component={Link} to="/" variant="h6" sx={{
            display: 'inline-flex', alignItems: 'center', gap: 1.15,
            color: '#142a46', textDecoration: 'none', fontWeight: 800, letterSpacing: '-0.035em',
          }}>
            <Box component="span" aria-hidden="true" sx={{
              display: 'grid', placeItems: 'center', width: 30, height: 30,
              borderRadius: '9px', bgcolor: 'primary.main', color: '#fff',
              '&::before': {
                content: '""', width: 7, height: 13, border: 'solid currentColor',
                borderWidth: '0 2.5px 2.5px 0', transform: 'translateY(-1px) rotate(45deg)',
              },
            }} />
            Checkly
          </Typography>
          {user && (
            <>
              <Box component="nav" aria-label="Основная навигация" sx={{
                display: 'flex', flexWrap: 'wrap', gap: 0.5,
                order: { xs: 1, md: 0 }, flexBasis: { xs: '100%', md: 'auto' },
              }}>
                {links.map((item) => (
                  <Button key={item.path} component={NavLink} to={item.path} sx={{
                    textTransform: 'none',
                    color: 'text.secondary',
                    '&.active': { color: 'primary.contrastText', bgcolor: 'primary.main' },
                    '&.active:hover': { bgcolor: 'primary.dark' },
                  }}>
                    {item.label}
                  </Button>
                ))}
              </Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                  {user.username} · {user.role === 'teacher' ? 'Преподаватель' : 'Студент'}
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={onLogout}
                  disabled={signingOut}
                  sx={{
                    borderRadius: 2, px: 1.5, py: 0.55, textTransform: 'none',
                    fontWeight: 650, color: 'text.primary', borderColor: 'divider', bgcolor: 'background.paper',
                    '&:hover': { bgcolor: 'action.hover', borderColor: 'text.secondary' },
                  }}
                >
                  Выйти
                </Button>
              </Box>
            </>
          )}
        </Toolbar>
      </Container>
    </AppBar>
  )
}
