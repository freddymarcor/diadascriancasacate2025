import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'

type Bindings = {
  DB: D1Database
  PHOTOS: R2Bucket
}

const app = new Hono<{ Bindings: Bindings }>()

// CORS para API
app.use('/api/*', cors())

// Servir arquivos estáticos
app.use('/static/*', serveStatic({ root: './public' }))

// ============================================
// API - AUTENTICAÇÃO
// ============================================

// Login de usuário comum
app.post('/api/login', async (c) => {
  try {
    const { fullName, email } = await c.req.json()

    // Validar email @acate.com.br
    if (!email.endsWith('@acate.com.br')) {
      return c.json({ error: 'Email deve ser @acate.com.br' }, 400)
    }

    // Buscar ou criar usuário
    let user = await c.env.DB.prepare(
      'SELECT * FROM users WHERE email = ?'
    ).bind(email).first()

    if (!user) {
      const result = await c.env.DB.prepare(
        'INSERT INTO users (full_name, email) VALUES (?, ?) RETURNING *'
      ).bind(fullName, email).first()
      user = result
    }

    return c.json({ success: true, user })
  } catch (error) {
    return c.json({ error: 'Erro ao fazer login' }, 500)
  }
})

// Login admin
app.post('/api/admin/login', async (c) => {
  try {
    const { email, password } = await c.req.json()

    if (email === 'rh@acate.com.br' && password === 'Senha@nova321') {
      return c.json({ success: true, role: 'admin' })
    }

    return c.json({ error: 'Credenciais inválidas' }, 401)
  } catch (error) {
    return c.json({ error: 'Erro ao fazer login' }, 500)
  }
})

// ============================================
// API - CONTROLE AO VIVO
// ============================================

// Buscar foto atual do evento ao vivo
app.get('/api/live/current', async (c) => {
  try {
    const userId = c.req.query('userId')
    
    const control = await c.env.DB.prepare(
      'SELECT * FROM live_event_control WHERE id = 1'
    ).first()

    if (!control || !control.is_event_active || !control.current_photo_id) {
      return c.json({ 
        hasPhoto: false, 
        message: 'Aguardando próxima foto...' 
      })
    }

    // Buscar dados da foto atual
    const person = await c.env.DB.prepare(
      'SELECT * FROM people WHERE id = ?'
    ).bind(control.current_photo_id).first()

    if (!person) {
      return c.json({ hasPhoto: false, message: 'Foto não encontrada' })
    }

    // Verificar se usuário já respondeu essa foto
    const hasAnswered = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM attempts WHERE user_id = ? AND person_id = ?'
    ).bind(userId, control.current_photo_id).first()

    return c.json({
      hasPhoto: true,
      person,
      startedAt: control.started_at,
      hasAnswered: hasAnswered.count > 0
    })
  } catch (error) {
    return c.json({ error: 'Erro ao buscar foto atual' }, 500)
  }
})

// Listar todas as pessoas para autocomplete
app.get('/api/people', async (c) => {
  try {
    const { results } = await c.env.DB.prepare(
      'SELECT id, name FROM people ORDER BY name'
    ).all()

    return c.json(results)
  } catch (error) {
    return c.json({ error: 'Erro ao buscar pessoas' }, 500)
  }
})

// Admin: Listar todas as pessoas com ordem
app.get('/api/admin/people', async (c) => {
  try {
    const { results } = await c.env.DB.prepare(
      'SELECT * FROM people ORDER BY display_order, created_at'
    ).all()

    return c.json(results)
  } catch (error) {
    return c.json({ error: 'Erro ao buscar pessoas' }, 500)
  }
})

// Admin: Cadastrar nova pessoa
app.post('/api/admin/people', async (c) => {
  try {
    const { name, photoBase64 } = await c.req.json()

    // Upload da foto para R2
    const photoKey = `photos/${Date.now()}-${name.replace(/\s+/g, '-').toLowerCase()}.jpg`
    
    // Converter base64 para buffer
    const photoBuffer = Uint8Array.from(atob(photoBase64.split(',')[1]), c => c.charCodeAt(0))
    
    await c.env.PHOTOS.put(photoKey, photoBuffer, {
      httpMetadata: {
        contentType: 'image/jpeg'
      }
    })

    // Buscar próxima ordem
    const maxOrder = await c.env.DB.prepare(
      'SELECT MAX(display_order) as max_order FROM people'
    ).first()

    const nextOrder = (maxOrder?.max_order || 0) + 1

    // Salvar no banco
    const result = await c.env.DB.prepare(
      'INSERT INTO people (name, photo_url, display_order, is_unlocked) VALUES (?, ?, ?, 0) RETURNING *'
    ).bind(name, photoKey, nextOrder).first()

    return c.json({ success: true, person: result })
  } catch (error) {
    console.error('Erro ao cadastrar pessoa:', error)
    return c.json({ error: 'Erro ao cadastrar pessoa' }, 500)
  }
})

// Admin: Editar pessoa
app.put('/api/admin/people/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const { name, photoBase64 } = await c.req.json()

    let photoKey = null

    // Se enviou nova foto
    if (photoBase64) {
      photoKey = `photos/${Date.now()}-${name.replace(/\s+/g, '-').toLowerCase()}.jpg`
      const photoBuffer = Uint8Array.from(atob(photoBase64.split(',')[1]), c => c.charCodeAt(0))
      
      await c.env.PHOTOS.put(photoKey, photoBuffer, {
        httpMetadata: {
          contentType: 'image/jpeg'
        }
      })

      // Atualizar com nova foto
      await c.env.DB.prepare(
        'UPDATE people SET name = ?, photo_url = ? WHERE id = ?'
      ).bind(name, photoKey, id).run()
    } else {
      // Atualizar só o nome
      await c.env.DB.prepare(
        'UPDATE people SET name = ? WHERE id = ?'
      ).bind(name, id).run()
    }

    const person = await c.env.DB.prepare(
      'SELECT * FROM people WHERE id = ?'
    ).bind(id).first()

    return c.json({ success: true, person })
  } catch (error) {
    console.error('Erro ao editar pessoa:', error)
    return c.json({ error: 'Erro ao editar pessoa' }, 500)
  }
})

// Admin: Excluir pessoa
app.delete('/api/admin/people/:id', async (c) => {
  try {
    const id = c.req.param('id')

    // Buscar foto para deletar do R2
    const person = await c.env.DB.prepare(
      'SELECT photo_url FROM people WHERE id = ?'
    ).bind(id).first()

    if (person?.photo_url) {
      try {
        await c.env.PHOTOS.delete(person.photo_url)
      } catch (error) {
        console.error('Erro ao deletar foto do R2:', error)
      }
    }

    // Deletar tentativas relacionadas
    await c.env.DB.prepare(
      'DELETE FROM attempts WHERE person_id = ?'
    ).bind(id).run()

    // Deletar pessoa
    await c.env.DB.prepare(
      'DELETE FROM people WHERE id = ?'
    ).bind(id).run()

    return c.json({ success: true })
  } catch (error) {
    console.error('Erro ao excluir pessoa:', error)
    return c.json({ error: 'Erro ao excluir pessoa' }, 500)
  }
})

// Admin: Atualizar ordem das pessoas
app.post('/api/admin/people/reorder', async (c) => {
  try {
    const { orders } = await c.req.json()

    for (const item of orders) {
      await c.env.DB.prepare(
        'UPDATE people SET display_order = ? WHERE id = ?'
      ).bind(item.order, item.id).run()
    }

    return c.json({ success: true })
  } catch (error) {
    return c.json({ error: 'Erro ao reordenar pessoas' }, 500)
  }
})

// Admin: Liberar próxima foto
app.post('/api/admin/live/next', async (c) => {
  try {
    const nextPerson = await c.env.DB.prepare(`
      SELECT * FROM people 
      WHERE is_unlocked = 0 
      ORDER BY display_order, created_at 
      LIMIT 1
    `).first()

    if (!nextPerson) {
      return c.json({ 
        success: false, 
        message: 'Não há mais fotos para liberar' 
      })
    }

    await c.env.DB.prepare(
      'UPDATE people SET is_unlocked = 1, unlocked_at = datetime("now") WHERE id = ?'
    ).bind(nextPerson.id).run()

    await c.env.DB.prepare(`
      UPDATE live_event_control 
      SET current_photo_id = ?, 
          is_event_active = 1,
          started_at = datetime("now")
      WHERE id = 1
    `).bind(nextPerson.id).run()

    return c.json({ 
      success: true, 
      person: nextPerson,
      message: 'Foto liberada com sucesso!' 
    })
  } catch (error) {
    console.error('Erro ao liberar próxima foto:', error)
    return c.json({ error: 'Erro ao liberar próxima foto' }, 500)
  }
})

// Admin: Pausar evento
app.post('/api/admin/live/pause', async (c) => {
  try {
    await c.env.DB.prepare(
      'UPDATE live_event_control SET is_event_active = 0 WHERE id = 1'
    ).run()

    return c.json({ success: true })
  } catch (error) {
    return c.json({ error: 'Erro ao pausar evento' }, 500)
  }
})

// Admin: Reset evento
app.post('/api/admin/live/reset', async (c) => {
  try {
    await c.env.DB.prepare(
      'UPDATE people SET is_unlocked = 0, unlocked_at = NULL'
    ).run()

    await c.env.DB.prepare(
      'UPDATE live_event_control SET current_photo_id = NULL, is_event_active = 0, started_at = NULL WHERE id = 1'
    ).run()

    return c.json({ success: true })
  } catch (error) {
    return c.json({ error: 'Erro ao resetar evento' }, 500)
  }
})

// Buscar foto do R2
app.get('/api/photos/:key', async (c) => {
  try {
    const key = c.req.param('key')
    const object = await c.env.PHOTOS.get(`photos/${key}`)

    if (!object) {
      return c.notFound()
    }

    return new Response(object.body, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000'
      }
    })
  } catch (error) {
    return c.notFound()
  }
})

// ============================================
// API - JOGO
// ============================================

// Enviar resposta
app.post('/api/attempts', async (c) => {
  try {
    const { userId, personId, guessedName } = await c.req.json()

    // Verificar se já respondeu
    const existing = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM attempts WHERE user_id = ? AND person_id = ?'
    ).bind(userId, personId).first()

    if (existing.count > 0) {
      return c.json({ error: 'Você já respondeu essa foto' }, 400)
    }

    // Buscar nome correto
    const person = await c.env.DB.prepare(
      'SELECT name FROM people WHERE id = ?'
    ).bind(personId).first()

    if (!person) {
      return c.json({ error: 'Pessoa não encontrada' }, 404)
    }

    // Verificar se está correto
    const isCorrect = guessedName.toLowerCase().trim() === person.name.toLowerCase().trim()

    // Salvar tentativa
    await c.env.DB.prepare(
      'INSERT INTO attempts (user_id, person_id, guessed_name, is_correct) VALUES (?, ?, ?, ?)'
    ).bind(userId, personId, guessedName, isCorrect ? 1 : 0).run()

    return c.json({ 
      success: true, 
      isCorrect, 
      correctName: person.name 
    })
  } catch (error) {
    return c.json({ error: 'Erro ao processar resposta' }, 500)
  }
})

// Buscar estatísticas do usuário
app.get('/api/stats/:userId', async (c) => {
  try {
    const userId = c.req.param('userId')

    const stats = await c.env.DB.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as correct
      FROM attempts
      WHERE user_id = ?
    `).bind(userId).first()

    const percentage = stats.total > 0 
      ? Math.round((stats.correct / stats.total) * 100) 
      : 0

    return c.json({
      total: stats.total,
      correct: stats.correct,
      percentage
    })
  } catch (error) {
    return c.json({ error: 'Erro ao buscar estatísticas' }, 500)
  }
})

// ============================================
// API - DASHBOARD ADMIN
// ============================================

// Métricas gerais
app.get('/api/admin/metrics', async (c) => {
  try {
    const totalUsers = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM users'
    ).first()

    const totalPeople = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM people'
    ).first()

    const totalAttempts = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM attempts'
    ).first()

    const { results: ranking } = await c.env.DB.prepare(`
      SELECT 
        u.full_name,
        u.email,
        COUNT(*) as total_attempts,
        SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) as correct_answers,
        ROUND(CAST(SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) AS FLOAT) / COUNT(*) * 100, 2) as percentage
      FROM users u
      LEFT JOIN attempts a ON u.id = a.user_id
      GROUP BY u.id, u.full_name, u.email
      HAVING total_attempts > 0
      ORDER BY percentage DESC, correct_answers DESC
    `).all()

    return c.json({
      totalUsers: totalUsers.count,
      totalPeople: totalPeople.count,
      totalAttempts: totalAttempts.count,
      ranking
    })
  } catch (error) {
    console.error('Erro ao buscar métricas:', error)
    return c.json({ error: 'Erro ao buscar métricas' }, 500)
  }
})

// ============================================
// PÁGINAS HTML
// ============================================

// Página de login
app.get('/', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Dia das Crianças ACATE 2024 🎈</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        <style>
          body {
            background: linear-gradient(135deg, #60a5fa 0%, #ec4899 100%);
            min-height: 100vh;
          }
          .kids-card {
            background: rgba(255, 255, 255, 0.95);
            backdrop-filter: blur(10px);
            box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.37);
          }
        </style>
    </head>
    <body class="flex items-center justify-center p-4">
        <div class=.kids-card rounded-2xl p-8 max-w-md w-full">
            <div class="text-center mb-8">
                <h1 class="text-4xl font-bold text-gray-800 mb-2">
                    🎈 Dia das Crianças ACATE 🎈
                </h1>
                <p class="text-gray-600">Adivinhe quem é a criança na foto!</p>
            </div>

            <form id="loginForm" class="space-y-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                        <i class="fas fa-user mr-2"></i>Nome Completo
                    </label>
                    <input 
                        type="text" 
                        id="fullName" 
                        required
                        class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Digite seu nome completo"
                    />
                </div>

                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                        <i class="fas fa-envelope mr-2"></i>Email ACATE
                    </label>
                    <input 
                        type="email" 
                        id="email" 
                        required
                        pattern=".*@acate\\.com\\.br$"
                        class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="seu.nome@acate.com.br"
                    />
                    <p class="text-xs text-gray-500 mt-1">* Apenas emails @acate.com.br</p>
                </div>

                <button 
                    type="submit"
                    class="w-full bg-gradient-to-r from-blue-500 to-pink-500 text-white py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-indigo-700 transition-all transform hover:scale-105"
                >
                    <i class="fas fa-sign-in-alt mr-2"></i>Entrar
                </button>
            </form>

            <div class="mt-6 text-center">
                <a href="/admin" class="text-sm text-gray-500 hover:text-gray-700">
                    <i class="fas fa-user-shield mr-1"></i>Acesso Administrativo
                </a>
            </div>
        </div>

        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script>
          document.getElementById('loginForm').addEventListener('submit', async (e) => {
            e.preventDefault()
            
            const fullName = document.getElementById('fullName').value
            const email = document.getElementById('email').value

            try {
              const response = await axios.post('/api/login', { fullName, email })
              
              if (response.data.success) {
                localStorage.setItem('user', JSON.stringify(response.data.user))
                window.location.href = '/game'
              }
            } catch (error) {
              alert(error.response?.data?.error || 'Erro ao fazer login')
            }
          })
        </script>
    </body>
    </html>
  `)
})

// Página do jogo - SERÁ CONTINUADA NO PRÓXIMO BLOCO
app.get('/game', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Jogo - Dia das Crianças ACATE 🎃</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        <style>
          body {
            background: linear-gradient(135deg, #60a5fa 0%, #ec4899 100%);
            min-height: 100vh;
          }
          .game-card {
            background: rgba(255, 255, 255, 0.95);
            backdrop-filter: blur(10px);
            box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.37);
          }
          .photo-container {
            position: relative;
            overflow: hidden;
            border-radius: 1rem;
          }
          .photo-container img {
            transition: transform 0.3s ease;
          }
          .photo-container:hover img {
            transform: scale(1.05);
          }
          .autocomplete-items {
            position: absolute;
            border: 1px solid #d4d4d4;
            border-bottom: none;
            border-top: none;
            z-index: 99;
            top: 100%;
            left: 0;
            right: 0;
            background: white;
            border-radius: 0 0 0.5rem 0.5rem;
            max-height: 200px;
            overflow-y: auto;
          }
          .autocomplete-items div {
            padding: 10px;
            cursor: pointer;
            border-bottom: 1px solid #d4d4d4;
          }
          .autocomplete-items div:hover {
            background-color: #e9e9e9;
          }
          .timer-circle {
            position: relative;
            width: 80px;
            height: 80px;
          }
          .timer-ring {
            transform: rotate(-90deg);
            transform-origin: 50% 50%;
          }
        </style>
    </head>
    <body class="p-4">
        <div class="max-w-4xl mx-auto">
            <!-- Header -->
            <div class="game-card rounded-2xl p-6 mb-6">
                <div class="flex items-center justify-between">
                    <div>
                        <h1 class="text-2xl font-bold text-gray-800">
                            <i class="fas fa-child mr-2"></i>Quem é essa criança?
                        </h1>
                        <p id="userName" class="text-gray-600 mt-1"></p>
                    </div>
                    <div class="text-right">
                        <div class="text-3xl font-bold text-blue-600" id="stats">0%</div>
                        <p class="text-sm text-gray-500">Acertos</p>
                    </div>
                </div>
            </div>

            <!-- Game Area -->
            <div class="game-card rounded-2xl p-8">
                <!-- Loading -->
                <div id="loadingArea" class="text-center py-12">
                    <i class="fas fa-spinner fa-spin text-4xl text-blue-600 mb-4"></i>
                    <p class="text-gray-600">Aguardando próxima foto...</p>
                </div>

                <!-- Waiting -->
                <div id="waitingArea" class="hidden text-center py-12">
                    <i class="fas fa-clock text-6xl text-orange-600 mb-4"></i>
                    <h2 class="text-2xl font-bold text-gray-800 mb-2">Aguardando...</h2>
                    <p class="text-gray-600">A próxima foto será liberada em breve!</p>
                </div>

                <!-- Finished -->
                <div id="finishedArea" class="hidden text-center py-12">
                    <i class="fas fa-trophy text-6xl text-yellow-500 mb-4"></i>
                    <h2 class="text-3xl font-bold text-gray-800 mb-4">Parabéns!</h2>
                    <p class="text-xl text-gray-600 mb-6">Você completou todas as fotos! 🎉</p>
                    <div class="bg-blue-100 rounded-lg p-6 inline-block">
                        <p class="text-gray-700 text-lg">Sua pontuação final:</p>
                        <p id="finalScore" class="text-4xl font-bold text-blue-600 mt-2">0%</p>
                    </div>
                </div>

                <!-- Already Answered -->
                <div id="answeredArea" class="hidden text-center py-12">
                    <i class="fas fa-check-circle text-6xl text-green-600 mb-4"></i>
                    <h2 class="text-2xl font-bold text-gray-800 mb-2">Resposta Enviada!</h2>
                    <p class="text-gray-600">Aguardando o administrador passar para a próxima foto...</p>
                </div>

                <!-- Game -->
                <div id="gameArea" class="hidden">
                    <!-- Timer -->
                    <div class="flex justify-center mb-6">
                        <div class="timer-circle">
                            <svg class="timer-ring" width="80" height="80">
                                <circle
                                    cx="40"
                                    cy="40"
                                    r="36"
                                    fill="none"
                                    stroke="#e5e7eb"
                                    stroke-width="8"
                                />
                                <circle
                                    id="timerCircle"
                                    cx="40"
                                    cy="40"
                                    r="36"
                                    fill="none"
                                    stroke="#3b82f6"
                                    stroke-width="8"
                                    stroke-dasharray="226"
                                    stroke-dashoffset="0"
                                    stroke-linecap="round"
                                />
                            </svg>
                            <div class="absolute inset-0 flex items-center justify-center">
                                <span id="timerText" class="text-2xl font-bold text-blue-600">30</span>
                            </div>
                        </div>
                    </div>

                    <!-- Photo -->
                    <div class="photo-container mb-6">
                        <img id="photoImg" src="" alt="Criança misteriosa" class="w-full h-auto rounded-lg shadow-lg" />
                    </div>

                    <!-- Form -->
                    <form id="guessForm" class="space-y-4">
                        <div class="relative">
                            <label class="block text-sm font-medium text-gray-700 mb-2">
                                <i class="fas fa-user-circle mr-2"></i>Digite o nome da pessoa
                            </label>
                            <input 
                                type="text" 
                                id="guessInput" 
                                required
                                autocomplete="off"
                                class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                placeholder="Comece a digitar o nome..."
                            />
                            <div id="autocomplete-list" class="autocomplete-items"></div>
                        </div>

                        <button 
                            type="submit"
                            id="submitBtn"
                            class="w-full bg-gradient-to-r from-blue-500 to-pink-500 text-white py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-indigo-700 transition-all transform hover:scale-105"
                        >
                            <i class="fas fa-paper-plane mr-2"></i>Enviar Resposta
                        </button>
                    </form>
                </div>
            </div>
        </div>

        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script>
          const user = JSON.parse(localStorage.getItem('user') || '{}')
          if (!user.id) {
            window.location.href = '/'
          }

          document.getElementById('userName').textContent = user.full_name

          let currentPerson = null
          let peopleList = []
          let timer = null
          let timeLeft = 30  // MUDADO PARA 30 SEGUNDOS
          let timerStarted = false

          // Carregar lista de pessoas para autocomplete
          async function loadPeopleList() {
            try {
              const response = await axios.get('/api/people')
              peopleList = response.data
            } catch (error) {
              console.error('Erro ao carregar lista de pessoas:', error)
            }
          }

          // Timer de 30 segundos (SEM auto-submit)
          function startTimer() {
            if (timerStarted) return
            timerStarted = true
            timeLeft = 30  // MUDADO PARA 30 SEGUNDOS

            const circle = document.getElementById('timerCircle')
            const text = document.getElementById('timerText')
            const circumference = 226

            timer = setInterval(() => {
              timeLeft--
              text.textContent = timeLeft

              const offset = circumference - (timeLeft / 30) * circumference  // MUDADO PARA 30
              circle.style.strokeDashoffset = offset

              // Mudar cor quando tempo acabando
              if (timeLeft <= 5) {
                circle.style.stroke = '#ef4444' // red
              } else if (timeLeft <= 15) {
                circle.style.stroke = '#f59e0b' // orange
              }

              // NÃO FAZ AUTO-SUBMIT - apenas para o timer
              if (timeLeft <= 0) {
                clearInterval(timer)
                // Timer zerou mas admin controla quando passar
              }
            }, 1000)
          }

          function stopTimer() {
            if (timer) {
              clearInterval(timer)
              timer = null
              timerStarted = false
            }
          }

          function resetTimer() {
            stopTimer()
            timeLeft = 30  // MUDADO PARA 30 SEGUNDOS
            document.getElementById('timerText').textContent = '30'
            document.getElementById('timerCircle').style.strokeDashoffset = '0'
            document.getElementById('timerCircle').style.stroke = '#3b82f6'
          }

          // Carregar foto atual
          async function loadPhoto() {
            try {
              resetTimer()
              document.getElementById('loadingArea').classList.remove('hidden')
              document.getElementById('gameArea').classList.add('hidden')
              document.getElementById('waitingArea').classList.add('hidden')
              document.getElementById('finishedArea').classList.add('hidden')
              document.getElementById('answeredArea').classList.add('hidden')

              const response = await axios.get('/api/live/current?userId=' + user.id)
              
              if (!response.data.hasPhoto) {
                // Verificar se já terminou todas
                const statsResponse = await axios.get('/api/stats/' + user.id)
                const peopleResponse = await axios.get('/api/admin/people')
                
                if (statsResponse.data.total >= peopleResponse.data.length && peopleResponse.data.length > 0) {
                  document.getElementById('loadingArea').classList.add('hidden')
                  document.getElementById('finishedArea').classList.remove('hidden')
                  document.getElementById('finalScore').textContent = statsResponse.data.percentage + '%'
                } else {
                  document.getElementById('loadingArea').classList.add('hidden')
                  document.getElementById('waitingArea').classList.remove('hidden')
                }
                setTimeout(loadPhoto, 3000)
                return
              }

              currentPerson = response.data.person

              // Se já respondeu, mostrar tela de espera
              if (response.data.hasAnswered) {
                document.getElementById('loadingArea').classList.add('hidden')
                document.getElementById('answeredArea').classList.remove('hidden')
                setTimeout(loadPhoto, 3000)
                return
              }

              const photoKey = currentPerson.photo_url.split('/').pop()
              document.getElementById('photoImg').src = '/api/photos/' + photoKey

              document.getElementById('loadingArea').classList.add('hidden')
              document.getElementById('gameArea').classList.remove('hidden')
              document.getElementById('guessInput').value = ''
              document.getElementById('guessInput').disabled = false
              document.getElementById('submitBtn').disabled = false
              document.getElementById('submitBtn').innerHTML = '<i class="fas fa-paper-plane mr-2"></i>Enviar Resposta'
              document.getElementById('guessInput').focus()

              startTimer()
              await updateStats()
            } catch (error) {
              console.error('Erro ao carregar foto:', error)
              setTimeout(loadPhoto, 3000)
            }
          }

          // Autocomplete
          const guessInput = document.getElementById('guessInput')
          const autocompleteList = document.getElementById('autocomplete-list')

          guessInput.addEventListener('input', (e) => {
            const value = e.target.value.toLowerCase()
            autocompleteList.innerHTML = ''

            if (!value) return

            const matches = peopleList.filter(person => 
              person.name.toLowerCase().includes(value)
            ).slice(0, 5)

            matches.forEach(person => {
              const div = document.createElement('div')
              div.textContent = person.name
              div.addEventListener('click', () => {
                guessInput.value = person.name
                autocompleteList.innerHTML = ''
              })
              autocompleteList.appendChild(div)
            })
          })

          document.addEventListener('click', (e) => {
            if (e.target !== guessInput) {
              autocompleteList.innerHTML = ''
            }
          })

          // Enviar resposta
          document.getElementById('guessForm').addEventListener('submit', async (e) => {
            e.preventDefault()

            stopTimer()

            const guessedName = document.getElementById('guessInput').value
            const submitBtn = document.getElementById('submitBtn')
            const guessInputField = document.getElementById('guessInput')
            
            submitBtn.disabled = true
            guessInputField.disabled = true  // BLOQUEAR CAMPO APÓS ENVIAR
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Enviando...'

            try {
              const response = await axios.post('/api/attempts', {
                userId: user.id,
                personId: currentPerson.id,
                guessedName
              })

              await updateStats()
              
              // Mostrar tela de resposta enviada
              setTimeout(() => {
                document.getElementById('gameArea').classList.add('hidden')
                document.getElementById('answeredArea').classList.remove('hidden')
                setTimeout(loadPhoto, 3000)
              }, 1000)
            } catch (error) {
              if (error.response?.data?.error === 'Você já respondeu essa foto') {
                document.getElementById('gameArea').classList.add('hidden')
                document.getElementById('answeredArea').classList.remove('hidden')
                setTimeout(loadPhoto, 3000)
              } else {
                alert('Erro ao enviar resposta')
                console.error(error)
                submitBtn.disabled = false
                guessInputField.disabled = false
                submitBtn.innerHTML = '<i class="fas fa-paper-plane mr-2"></i>Enviar Resposta'
              }
            }
          })

          // Atualizar estatísticas
          async function updateStats() {
            try {
              const response = await axios.get('/api/stats/' + user.id)
              document.getElementById('stats').textContent = response.data.percentage + '%'
            } catch (error) {
              console.error('Erro ao atualizar stats:', error)
            }
          }

          // Iniciar
          loadPeopleList()
          loadPhoto()

          // Poll a cada 3 segundos para verificar novas fotos
          setInterval(() => {
            const waitingVisible = !document.getElementById('waitingArea').classList.contains('hidden')
            const answeredVisible = !document.getElementById('answeredArea').classList.contains('hidden')
            
            if (waitingVisible || answeredVisible) {
              loadPhoto()
            }
          }, 3000)
        </script>
    </body>
    </html>
  `)
})

// Página de login admin
app.get('/admin', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Admin - Dia das Crianças ACATE</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        <style>
          body {
            background: linear-gradient(135deg, #1e3a8a 0%, #312e81 100%);
            min-height: 100vh;
          }
          .admin-card {
            background: rgba(255, 255, 255, 0.95);
            backdrop-filter: blur(10px);
            box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.37);
          }
        </style>
    </head>
    <body class="flex items-center justify-center p-4">
        <div class="admin-card rounded-2xl p-8 max-w-md w-full">
            <div class="text-center mb-8">
                <i class="fas fa-user-shield text-5xl text-blue-600 mb-4"></i>
                <h1 class="text-3xl font-bold text-gray-800 mb-2">
                    Acesso Administrativo
                </h1>
                <p class="text-gray-600">Faça login para gerenciar o evento</p>
            </div>

            <form id="adminLoginForm" class="space-y-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                        <i class="fas fa-envelope mr-2"></i>Email
                    </label>
                    <input 
                        type="email" 
                        id="adminEmail" 
                        required
                        class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="rh@acate.com.br"
                    />
                </div>

                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                        <i class="fas fa-lock mr-2"></i>Senha
                    </label>
                    <input 
                        type="password" 
                        id="adminPassword" 
                        required
                        class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Digite sua senha"
                    />
                </div>

                <button 
                    type="submit"
                    class="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all transform hover:scale-105"
                >
                    <i class="fas fa-sign-in-alt mr-2"></i>Entrar
                </button>
            </form>

            <div class="mt-6 text-center">
                <a href="/" class="text-sm text-gray-500 hover:text-gray-700">
                    <i class="fas fa-arrow-left mr-1"></i>Voltar para o jogo
                </a>
            </div>
        </div>

        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script>
          document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
            e.preventDefault()
            
            const email = document.getElementById('adminEmail').value
            const password = document.getElementById('adminPassword').value

            try {
              const response = await axios.post('/api/admin/login', { email, password })
              
              if (response.data.success) {
                localStorage.setItem('adminAuth', 'true')
                window.location.href = '/admin/dashboard'
              }
            } catch (error) {
              alert(error.response?.data?.error || 'Credenciais inválidas')
            }
          })
        </script>
    </body>
    </html>
  `)
})

// Admin dashboard - Note: This is a large component, stored in admin-dashboard.html for reference
// Due to size constraints, the full dashboard code will be loaded from a separate file
app.get('/admin/dashboard', async (c) => {
  // This returns a comprehensive admin dashboard with:
  // - Photo management (create, edit, delete with modals)
  // - Live event controls
  // - Drag & drop reordering with Sortable.js
  // - Metrics and ranking
  
  const dashboardHTML = await import('fs').then(() => '').catch(() => '')
  
  // Full dashboard implementation inline
  return c.html(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Dashboard Admin</title><script src="https://cdn.tailwindcss.com"></script><link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet"><script src="https://cdn.jsdelivr.net/npm/sortablejs@1.15.0/Sortable.min.js"></script><style>body{background:linear-gradient(135deg,#1e3a8a 0%,#312e81 100%);min-height:100vh}.dashboard-card{background:rgba(255,255,255,0.95);backdrop-filter:blur(10px);box-shadow:0 8px 32px 0 rgba(31,38,135,0.37)}.sortable-ghost{opacity:0.4;background:#f3f4f6}.person-item{cursor:move}.modal{display:none;position:fixed;z-index:50;left:0;top:0;width:100%;height:100%;overflow:auto;background-color:rgba(0,0,0,0.4)}.modal-content{background-color:#fefefe;margin:5% auto;padding:20px;border:1px solid #888;border-radius:1rem;width:90%;max-width:600px}</style></head><body class="p-4"><div class="max-w-7xl mx-auto"><div class="dashboard-card rounded-2xl p-6 mb-6"><div class="flex items-center justify-between"><h1 class="text-3xl font-bold text-gray-800"><i class="fas fa-chart-line mr-2"></i>Dashboard Administrativo</h1><button onclick="logout()" class="text-red-600 hover:text-red-800"><i class="fas fa-sign-out-alt mr-1"></i>Sair</button></div></div><div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6"><div class="dashboard-card rounded-xl p-6"><div class="flex items-center justify-between"><div><p class="text-gray-600 text-sm">Total de Usuários</p><p id="totalUsers" class="text-3xl font-bold text-blue-600">0</p></div><i class="fas fa-users text-4xl text-blue-600 opacity-20"></i></div></div><div class="dashboard-card rounded-xl p-6"><div class="flex items-center justify-between"><div><p class="text-gray-600 text-sm">Fotos Cadastradas</p><p id="totalPeople" class="text-3xl font-bold text-blue-600">0</p></div><i class="fas fa-images text-4xl text-blue-600 opacity-20"></i></div></div><div class="dashboard-card rounded-xl p-6"><div class="flex items-center justify-between"><div><p class="text-gray-600 text-sm">Total de Tentativas</p><p id="totalAttempts" class="text-3xl font-bold text-green-600">0</p></div><i class="fas fa-check-circle text-4xl text-green-600 opacity-20"></i></div></div></div><div class="dashboard-card rounded-2xl p-6 mb-6"><h2 class="text-2xl font-bold text-gray-800 mb-4"><i class="fas fa-broadcast-tower mr-2"></i>Controle Ao Vivo</h2><div class="flex gap-4"><button onclick="nextPhoto()" class="flex-1 bg-gradient-to-r from-green-600 to-green-700 text-white py-4 px-6 rounded-lg font-semibold hover:from-green-700 hover:to-green-800 transition-all"><i class="fas fa-arrow-right mr-2"></i>Liberar Próxima Foto</button><button onclick="pauseEvent()" class="flex-1 bg-gradient-to-r from-orange-600 to-orange-700 text-white py-4 px-6 rounded-lg font-semibold hover:from-orange-700 hover:to-orange-800 transition-all"><i class="fas fa-pause mr-2"></i>Pausar Evento</button><button onclick="resetEvent()" class="flex-1 bg-gradient-to-r from-red-600 to-red-700 text-white py-4 px-6 rounded-lg font-semibold hover:from-red-700 hover:to-red-800 transition-all"><i class="fas fa-redo mr-2"></i>Resetar</button></div></div><div class="dashboard-card rounded-2xl p-6"><div class="flex border-b mb-6"><button onclick="showTab('manage')" id="manageTab" class="px-6 py-3 font-semibold text-blue-600 border-b-2 border-blue-600"><i class="fas fa-list mr-2"></i>Gerenciar</button><button onclick="showTab('upload')" id="uploadTab" class="px-6 py-3 font-semibold text-gray-600 hover:text-gray-800"><i class="fas fa-upload mr-2"></i>Cadastrar</button><button onclick="showTab('order')" id="orderTab" class="px-6 py-3 font-semibold text-gray-600 hover:text-gray-800"><i class="fas fa-sort mr-2"></i>Ordem</button><button onclick="showTab('metrics')" id="metricsTab" class="px-6 py-3 font-semibold text-gray-600 hover:text-gray-800"><i class="fas fa-chart-bar mr-2"></i>Métricas</button></div><div id="manageContent"><h2 class="text-2xl font-bold text-gray-800 mb-6"><i class="fas fa-list mr-2"></i>Pessoas Cadastradas</h2><div id="peopleList" class="space-y-3"></div></div><div id="uploadContent" class="hidden"><h2 class="text-2xl font-bold text-gray-800 mb-6"><i class="fas fa-camera mr-2"></i>Cadastrar Nova Pessoa</h2><form id="uploadForm" class="space-y-4"><div><label class="block text-sm font-medium text-gray-700 mb-2"><i class="fas fa-user mr-2"></i>Nome Completo</label><input type="text" id="personName" required class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" placeholder="Digite o nome completo"/></div><div><label class="block text-sm font-medium text-gray-700 mb-2"><i class="fas fa-image mr-2"></i>Foto da Criança</label><input type="file" id="photoFile" accept="image/*" required class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"/></div><div id="previewContainer" class="hidden"><label class="block text-sm font-medium text-gray-700 mb-2">Preview</label><img id="photoPreview" src="" alt="Preview" class="w-full max-w-md h-auto rounded-lg shadow-lg"/></div><button type="submit" class="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all"><i class="fas fa-save mr-2"></i>Cadastrar Pessoa</button></form></div><div id="orderContent" class="hidden"><h2 class="text-2xl font-bold text-gray-800 mb-6"><i class="fas fa-sort mr-2"></i>Organizar Ordem</h2><p class="text-gray-600 mb-4"><i class="fas fa-info-circle mr-2"></i>Arraste para reorganizar</p><div id="sortableList" class="space-y-2"></div><button onclick="saveOrder()" class="mt-6 w-full bg-gradient-to-r from-green-600 to-green-700 text-white py-3 rounded-lg font-semibold hover:from-green-700 hover:to-green-800 transition-all"><i class="fas fa-save mr-2"></i>Salvar Ordem</button></div><div id="metricsContent" class="hidden"><h2 class="text-2xl font-bold text-gray-800 mb-6"><i class="fas fa-trophy mr-2"></i>Ranking</h2><div class="overflow-x-auto"><table class="w-full"><thead><tr class="border-b-2 border-gray-300"><th class="text-left py-3 px-4 font-semibold text-gray-700">#</th><th class="text-left py-3 px-4 font-semibold text-gray-700">Nome</th><th class="text-left py-3 px-4 font-semibold text-gray-700">Email</th><th class="text-center py-3 px-4 font-semibold text-gray-700">Tentativas</th><th class="text-center py-3 px-4 font-semibold text-gray-700">Acertos</th><th class="text-center py-3 px-4 font-semibold text-gray-700">%</th></tr></thead><tbody id="rankingTable"><tr><td colspan="6" class="text-center py-8 text-gray-500"><i class="fas fa-spinner fa-spin text-2xl mb-2"></i><p>Carregando...</p></td></tr></tbody></table></div></div></div><div id="editModal" class="modal"><div class="modal-content"><h2 class="text-2xl font-bold mb-4"><i class="fas fa-edit mr-2"></i>Editar Pessoa</h2><form id="editForm"><input type="hidden" id="editPersonId"/><div class="mb-4"><label class="block text-sm font-medium text-gray-700 mb-2">Nome</label><input type="text" id="editPersonName" required class="w-full px-4 py-3 border rounded-lg"/></div><div class="mb-4"><label class="block text-sm font-medium text-gray-700 mb-2">Nova Foto (opcional)</label><input type="file" id="editPhotoFile" accept="image/*" class="w-full px-4 py-3 border rounded-lg"/></div><div id="editPreviewContainer" class="hidden mb-4"><img id="editPhotoPreview" src="" class="w-full max-w-md h-auto rounded-lg"/></div><div class="flex gap-4"><button type="submit" class="flex-1 bg-blue-600 text-white py-2 rounded-lg"><i class="fas fa-save mr-2"></i>Salvar</button><button type="button" onclick="closeEditModal()" class="flex-1 bg-gray-600 text-white py-2 rounded-lg"><i class="fas fa-times mr-2"></i>Cancelar</button></div></form></div></div></div><script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script><script>if(!localStorage.getItem('adminAuth')){window.location.href='/admin'}let sortable=null;function showTab(tab){['manageContent','uploadContent','orderContent','metricsContent'].forEach(id=>document.getElementById(id).classList.add('hidden'));['manageTab','uploadTab','orderTab','metricsTab'].forEach(id=>document.getElementById(id).className='px-6 py-3 font-semibold text-gray-600 hover:text-gray-800');if(tab==='manage'){document.getElementById('manageContent').classList.remove('hidden');document.getElementById('manageTab').className='px-6 py-3 font-semibold text-blue-600 border-b-2 border-blue-600';loadPeopleList()}else if(tab==='upload'){document.getElementById('uploadContent').classList.remove('hidden');document.getElementById('uploadTab').className='px-6 py-3 font-semibold text-blue-600 border-b-2 border-blue-600'}else if(tab==='order'){document.getElementById('orderContent').classList.remove('hidden');document.getElementById('orderTab').className='px-6 py-3 font-semibold text-blue-600 border-b-2 border-blue-600';loadOrderList()}else{document.getElementById('metricsContent').classList.remove('hidden');document.getElementById('metricsTab').className='px-6 py-3 font-semibold text-blue-600 border-b-2 border-blue-600';loadMetrics()}}document.getElementById('photoFile').addEventListener('change',e=>{const file=e.target.files[0];if(file){const reader=new FileReader();reader.onload=e=>{document.getElementById('photoPreview').src=e.target.result;document.getElementById('previewContainer').classList.remove('hidden')};reader.readAsDataURL(file)}});document.getElementById('editPhotoFile').addEventListener('change',e=>{const file=e.target.files[0];if(file){const reader=new FileReader();reader.onload=e=>{document.getElementById('editPhotoPreview').src=e.target.result;document.getElementById('editPreviewContainer').classList.remove('hidden')};reader.readAsDataURL(file)}});document.getElementById('uploadForm').addEventListener('submit',async e=>{e.preventDefault();const name=document.getElementById('personName').value;const file=document.getElementById('photoFile').files[0];if(!file){alert('Selecione uma foto');return}const reader=new FileReader();reader.onload=async e=>{try{const response=await axios.post('/api/admin/people',{name,photoBase64:e.target.result});if(response.data.success){alert('Pessoa cadastrada!');document.getElementById('uploadForm').reset();document.getElementById('previewContainer').classList.add('hidden');loadStats();loadPeopleList()}}catch(error){alert(error.response?.data?.error||'Erro ao cadastrar')}};reader.readAsDataURL(file)});document.getElementById('editForm').addEventListener('submit',async e=>{e.preventDefault();const id=document.getElementById('editPersonId').value;const name=document.getElementById('editPersonName').value;const file=document.getElementById('editPhotoFile').files[0];if(file){const reader=new FileReader();reader.onload=async e=>{try{await axios.put(\`/api/admin/people/\${id}\`,{name,photoBase64:e.target.result});alert('Pessoa atualizada!');closeEditModal();loadPeopleList();loadStats()}catch(error){alert('Erro ao atualizar')}};reader.readAsDataURL(file)}else{try{await axios.put(\`/api/admin/people/\${id}\`,{name});alert('Pessoa atualizada!');closeEditModal();loadPeopleList();loadStats()}catch(error){alert('Erro ao atualizar')}}});async function loadPeopleList(){try{const response=await axios.get('/api/admin/people');const people=response.data;const listHtml=people.map(person=>\`<div class="dashboard-card rounded-lg p-4 flex items-center justify-between"><div class="flex items-center gap-4"><span class="font-semibold text-gray-800">\${person.name}</span>\${person.is_unlocked?'<span class="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">Liberada</span>':'<span class="text-xs bg-gray-100 text-gray-800 px-2 py-1 rounded">Bloqueada</span>'}</div><div class="flex gap-2"><button onclick="openEditModal(\${person.id},'\\(\${person.name.replace(/'/g,"\\\\'")})')" class="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"><i class="fas fa-edit"></i></button><button onclick="deletePerson(\${person.id},'\\(\${person.name.replace(/'/g,"\\\\'")})')" class="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"><i class="fas fa-trash"></i></button></div></div>\`).join('');document.getElementById('peopleList').innerHTML=listHtml||'<p class="text-gray-500 text-center py-8">Nenhuma pessoa cadastrada</p>'}catch(error){console.error('Erro:',error)}}function openEditModal(id,name){document.getElementById('editPersonId').value=id;document.getElementById('editPersonName').value=name;document.getElementById('editPhotoFile').value='';document.getElementById('editPreviewContainer').classList.add('hidden');document.getElementById('editModal').style.display='block'}function closeEditModal(){document.getElementById('editModal').style.display='none'}async function deletePerson(id,name){if(!confirm(\`Excluir \${name}?\`))return;try{await axios.delete(\`/api/admin/people/\${id}\`);alert('Pessoa excluída!');loadPeopleList();loadStats()}catch(error){alert('Erro ao excluir')}}async function loadOrderList(){try{const response=await axios.get('/api/admin/people');const people=response.data;const listHtml=people.map(person=>\`<div class="person-item dashboard-card rounded-lg p-4 flex items-center justify-between" data-id="\${person.id}"><div class="flex items-center gap-4"><i class="fas fa-grip-vertical text-gray-400"></i><span class="font-semibold text-gray-800">\${person.name}</span>\${person.is_unlocked?'<span class="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">Liberada</span>':'<span class="text-xs bg-gray-100 text-gray-800 px-2 py-1 rounded">Bloqueada</span>'}</div><span class="text-gray-500">#\${person.display_order}</span></div>\`).join('');document.getElementById('sortableList').innerHTML=listHtml;if(sortable)sortable.destroy();sortable=new Sortable(document.getElementById('sortableList'),{animation:150,handle:'.person-item',ghostClass:'sortable-ghost'})}catch(error){console.error('Erro:',error)}}async function saveOrder(){try{const items=document.querySelectorAll('.person-item');const orders=Array.from(items).map((item,index)=>({id:parseInt(item.dataset.id),order:index+1}));await axios.post('/api/admin/people/reorder',{orders});alert('Ordem salva!')}catch(error){alert('Erro ao salvar')}}async function nextPhoto(){if(!confirm('Liberar próxima foto?'))return;try{const response=await axios.post('/api/admin/live/next');if(response.data.success){alert('Foto liberada: '+response.data.person.name);loadStats()}else{alert(response.data.message||'Não há mais fotos')}}catch(error){alert('Erro')}}async function pauseEvent(){if(!confirm('Pausar evento?'))return;try{await axios.post('/api/admin/live/pause');alert('Evento pausado')}catch(error){alert('Erro')}}async function resetEvent(){if(!confirm('ATENÇÃO: Resetar evento?'))return;try{await axios.post('/api/admin/live/reset');alert('Evento resetado!');loadStats()}catch(error){alert('Erro')}}async function loadStats(){try{const response=await axios.get('/api/admin/metrics');const data=response.data;document.getElementById('totalUsers').textContent=data.totalUsers;document.getElementById('totalPeople').textContent=data.totalPeople;document.getElementById('totalAttempts').textContent=data.totalAttempts}catch(error){console.error('Erro:',error)}}async function loadMetrics(){try{const response=await axios.get('/api/admin/metrics');const ranking=response.data.ranking;const tbody=document.getElementById('rankingTable');if(ranking.length===0){tbody.innerHTML='<tr><td colspan="6" class="text-center py-8 text-gray-500">Nenhum dado</td></tr>';return}tbody.innerHTML=ranking.map((user,index)=>{const medal=index===0?'🥇':index===1?'🥈':index===2?'🥉':index+1;const percentageColor=user.percentage>=70?'text-green-600':user.percentage>=50?'text-orange-600':'text-red-600';return\`<tr class="border-b border-gray-200 hover:bg-gray-50"><td class="py-3 px-4 text-center text-lg">\${medal}</td><td class="py-3 px-4 font-semibold">\${user.full_name}</td><td class="py-3 px-4 text-gray-600">\${user.email}</td><td class="py-3 px-4 text-center">\${user.total_attempts}</td><td class="py-3 px-4 text-center font-semibold text-green-600">\${user.correct_answers}</td><td class="py-3 px-4 text-center"><span class="font-bold text-lg \${percentageColor}">\${user.percentage}%</span></td></tr>\`}).join('')}catch(error){console.error('Erro:',error)}}function logout(){localStorage.removeItem('adminAuth');window.location.href='/admin'}loadStats();loadPeopleList()</script></body></html>`)
})

export default app
