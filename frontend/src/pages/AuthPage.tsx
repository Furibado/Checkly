import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { Link } from 'react-router'
import type { Registration, Role, Credentials, User } from '../app/api'
import { isStudyGroup, studyGroups } from '../entities/assignment/assignment'

interface Props {
  mode: 'login' | 'register'
  signIn: (data: Credentials) => Promise<User>
  signUp: (data: Registration) => Promise<User>
  onSuccess: (user: User) => void
}

export default function AuthPage({ mode, signIn, signUp, onSuccess }: Props) {
  const register = mode === 'register'
  const [role, setRole] = useState<Role>('student')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const credentials = {
      username: String(form.get('username')).trim(),
      password: String(form.get('password')),
    }
    const group = form.get('study_group')
    if (register && role === 'student' && !isStudyGroup(group)) {
      setError('Выберите свою учебную группу.')
      return
    }
    setPending(true)
    setError('')
    try {
      const user = register
        ? await signUp({ ...credentials, role, study_group: role === 'student' && isStudyGroup(group) ? group : undefined })
        : await signIn(credentials)
      onSuccess(user)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось связаться с сервером.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Box
      component="main"
      aria-labelledby="auth-title"
      sx={{ flex: 1, display: 'grid', placeItems: 'center', px: 2, py: { xs: 3, sm: 5 } }}
    >
      <Paper
        elevation={0}
        sx={{
          width: '100%',
          maxWidth: 440,
          p: { xs: 2.5, sm: 4 },
          border: 1,
          borderColor: 'divider',
          borderRadius: 4,
          boxShadow: '0 12px 36px rgba(22, 51, 92, 0.08)',
        }}
      >
        <Typography id="auth-title" component="h1" variant="h5"
          sx={{ fontWeight: 750, textAlign: 'center', mb: 3 }}>
          {register ? 'Регистрация в Checkly' : 'Вход в Checkly'}
        </Typography>
        <Stack component="form" onSubmit={submit} spacing={2}
          sx={{ '& .MuiButton-root': { textTransform: 'none', fontWeight: 650, py: 1 } }}>
          <TextField autoFocus name="username" label="Логин" autoComplete="username"
            slotProps={{ htmlInput: { required: true, minLength: 3, maxLength: 40, pattern: '[a-zA-Z0-9_.\\-]+' } }}
            helperText={register ? 'От 3 до 40 символов.' : undefined} />
          <TextField type="password" name="password" label="Пароль"
            autoComplete={register ? 'new-password' : 'current-password'}
            slotProps={{ htmlInput: { required: true, minLength: register ? 8 : 1, maxLength: 128 } }}
            helperText={register ? 'От 8 символов.' : undefined} />
          {register && (
            <TextField select label="Роль" value={role} onChange={(event) => setRole(event.target.value as Role)}>
              <MenuItem value="student">Студент</MenuItem>
              <MenuItem value="teacher">Преподаватель</MenuItem>
            </TextField>
          )}
          {register && role === 'student' && (
            <TextField select required name="study_group" label="Группа" defaultValue="">
              {studyGroups.map((group) => <MenuItem key={group} value={group}>{group}</MenuItem>)}
            </TextField>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Button type="submit" variant="contained" disableElevation disabled={pending} sx={{ borderRadius: 2 }}>
            {register ? 'Зарегистрироваться' : 'Войти'}
          </Button>
          <Button component={Link} to={register ? '/login' : '/register'}>
            {register ? 'Уже есть аккаунт' : 'Создать аккаунт'}
          </Button>
        </Stack>
      </Paper>
    </Box>
  )
}
