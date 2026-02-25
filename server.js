const express = require('express');
const session = require('express-session');
const Database = require('better-sqlite3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

// Database setup
const db = new Database(path.join(__dirname, 'tasks.db'));

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    owner TEXT,
    deadline TEXT,
    status TEXT DEFAULT 'todo',
    priority TEXT DEFAULT 'medium',
    parent_id TEXT,
    position INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_id) REFERENCES tasks(id) ON DELETE CASCADE
  );
  
  CREATE TABLE IF NOT EXISTS owners (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT DEFAULT '#667eea'
  );
`);

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: 'task-dashboard-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// Auth
const VALID_USER = 'SO';
const VALID_PASS = 'SO';

function requireAuth(req, res, next) {
  if (req.session.authenticated) {
    next();
  } else {
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      res.status(401).json({ error: 'Unauthorized' });
    } else {
      res.redirect('/login');
    }
  }
}

// Helper functions
function getAllTasks() {
  const tasks = db.prepare(`
    SELECT * FROM tasks WHERE parent_id IS NULL ORDER BY position, created_at
  `).all();
  
  tasks.forEach(task => {
    task.subtasks = db.prepare(`
      SELECT * FROM tasks WHERE parent_id = ? ORDER BY position, created_at
    `).all(task.id);
  });
  
  return tasks;
}

function getOwners() {
  return db.prepare('SELECT * FROM owners ORDER BY name').all();
}

// Routes
app.get('/login', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Login - Task Dashboard</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { 
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .login-box {
          background: white;
          padding: 40px;
          border-radius: 16px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.3);
          width: 100%;
          max-width: 400px;
        }
        h1 { text-align: center; margin-bottom: 10px; color: #1a1a2e; }
        .subtitle { text-align: center; color: #666; margin-bottom: 30px; }
        .form-group { margin-bottom: 20px; }
        label { display: block; margin-bottom: 8px; font-weight: 600; color: #333; }
        input[type="text"], input[type="password"] {
          width: 100%;
          padding: 14px 16px;
          border: 2px solid #e0e0e0;
          border-radius: 8px;
          font-size: 16px;
        }
        input:focus { outline: none; border-color: #667eea; }
        button {
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
        }
        .icon { text-align: center; font-size: 48px; margin-bottom: 20px; }
      </style>
    </head>
    <body>
      <div class="login-box">
        <div class="icon">✅</div>
        <h1>Task Dashboard</h1>
        <p class="subtitle">Stay organized, get things done</p>
        <form method="POST" action="/login">
          <div class="form-group">
            <label>Login</label>
            <input type="text" name="username" required autofocus>
          </div>
          <div class="form-group">
            <label>Password</label>
            <input type="password" name="password" required>
          </div>
          <button type="submit">Sign In</button>
        </form>
      </div>
    </body>
    </html>
  `);
});

app.post('/login', (req, res) => {
  if (req.body.username === VALID_USER && req.body.password === VALID_PASS) {
    req.session.authenticated = true;
    res.redirect('/');
  } else {
    res.redirect('/login?error=1');
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

// Main dashboard
app.get('/', requireAuth, (req, res) => {
  const tasks = getAllTasks();
  const owners = getOwners();
  const filter = req.query.filter || 'all';
  const ownerFilter = req.query.owner || '';
  
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Task Dashboard</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { 
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: #f0f2f5;
          min-height: 100vh;
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 20px 30px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          position: sticky;
          top: 0;
          z-index: 100;
        }
        .header h1 { font-size: 22px; display: flex; align-items: center; gap: 10px; }
        .header-actions { display: flex; gap: 15px; align-items: center; }
        .header a { color: white; text-decoration: none; opacity: 0.9; }
        .container { max-width: 1200px; margin: 0 auto; padding: 30px; }
        
        .filters {
          background: white;
          padding: 20px;
          border-radius: 12px;
          margin-bottom: 25px;
          display: flex;
          gap: 15px;
          flex-wrap: wrap;
          align-items: center;
          box-shadow: 0 2px 8px rgba(0,0,0,0.06);
        }
        .filter-group { display: flex; align-items: center; gap: 8px; }
        .filter-group label { font-weight: 500; color: #666; font-size: 14px; }
        select, .search-input {
          padding: 8px 12px;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 14px;
        }
        
        .btn {
          padding: 10px 20px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .btn:hover { opacity: 0.9; }
        .btn-sm { padding: 6px 12px; font-size: 12px; }
        .btn-outline { 
          background: white; 
          color: #667eea; 
          border: 1px solid #667eea; 
        }
        .btn-success { background: #10b981; }
        .btn-danger { background: #ef4444; }
        
        .task-list { display: flex; flex-direction: column; gap: 12px; }
        
        .task-card {
          background: white;
          border-radius: 12px;
          padding: 20px;
          box-shadow: 0 2px 8px rgba(0,0,0,0.06);
          border-left: 4px solid #667eea;
        }
        .task-card.status-done { border-left-color: #10b981; opacity: 0.7; }
        .task-card.status-in-progress { border-left-color: #f59e0b; }
        .task-card.priority-high { border-left-color: #ef4444; }
        
        .task-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 10px;
        }
        .task-title {
          font-size: 16px;
          font-weight: 600;
          color: #1a1a2e;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .task-title input[type="checkbox"] {
          width: 20px;
          height: 20px;
          cursor: pointer;
        }
        .task-meta {
          display: flex;
          gap: 15px;
          font-size: 13px;
          color: #666;
          margin-top: 8px;
          flex-wrap: wrap;
        }
        .task-meta span { display: flex; align-items: center; gap: 4px; }
        .owner-badge {
          background: #667eea;
          color: white;
          padding: 2px 10px;
          border-radius: 12px;
          font-size: 12px;
          font-weight: 500;
        }
        .deadline { color: #666; }
        .deadline.overdue { color: #ef4444; font-weight: 600; }
        .deadline.soon { color: #f59e0b; }
        
        .task-description {
          color: #666;
          font-size: 14px;
          margin: 10px 0;
          line-height: 1.5;
        }
        
        .subtasks {
          margin-top: 15px;
          padding-top: 15px;
          border-top: 1px solid #eee;
        }
        .subtasks-header {
          font-size: 13px;
          font-weight: 600;
          color: #666;
          margin-bottom: 10px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .subtask {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 0;
          border-bottom: 1px solid #f0f0f0;
        }
        .subtask:last-child { border-bottom: none; }
        .subtask input[type="checkbox"] { width: 16px; height: 16px; }
        .subtask-title { flex: 1; font-size: 14px; }
        .subtask-title.done { text-decoration: line-through; color: #999; }
        .subtask-meta { font-size: 12px; color: #999; }
        
        .task-actions {
          display: flex;
          gap: 8px;
        }
        .action-btn {
          padding: 4px 8px;
          font-size: 12px;
          background: #f0f0f0;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          color: #666;
        }
        .action-btn:hover { background: #e0e0e0; }
        
        .modal-overlay {
          display: none;
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.5);
          z-index: 1000;
          align-items: center;
          justify-content: center;
        }
        .modal-overlay.active { display: flex; }
        .modal {
          background: white;
          border-radius: 16px;
          padding: 30px;
          width: 100%;
          max-width: 500px;
          max-height: 90vh;
          overflow-y: auto;
        }
        .modal h2 { margin-bottom: 20px; color: #1a1a2e; }
        .form-group { margin-bottom: 15px; }
        .form-group label { display: block; margin-bottom: 6px; font-weight: 500; color: #333; font-size: 14px; }
        .form-group input, .form-group textarea, .form-group select {
          width: 100%;
          padding: 10px 12px;
          border: 1px solid #ddd;
          border-radius: 8px;
          font-size: 14px;
        }
        .form-group textarea { min-height: 80px; resize: vertical; }
        .form-row { display: flex; gap: 15px; }
        .form-row .form-group { flex: 1; }
        .modal-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px; }
        
        .empty-state {
          text-align: center;
          padding: 60px 20px;
          color: #999;
        }
        .empty-state .icon { font-size: 48px; margin-bottom: 15px; }
        
        .stats {
          display: flex;
          gap: 20px;
          margin-bottom: 25px;
        }
        .stat-card {
          background: white;
          padding: 20px;
          border-radius: 12px;
          flex: 1;
          text-align: center;
          box-shadow: 0 2px 8px rgba(0,0,0,0.06);
        }
        .stat-number { font-size: 32px; font-weight: 700; color: #667eea; }
        .stat-label { font-size: 13px; color: #666; margin-top: 5px; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>✅ Task Dashboard</h1>
        <div class="header-actions">
          <button class="btn" onclick="openModal('task')">+ New Task</button>
          <button class="btn btn-outline" onclick="openModal('owner')">+ Add Owner</button>
          <a href="/logout">Sign Out</a>
        </div>
      </div>
      
      <div class="container">
        <div class="stats">
          <div class="stat-card">
            <div class="stat-number">${tasks.filter(t => t.status === 'todo').length}</div>
            <div class="stat-label">To Do</div>
          </div>
          <div class="stat-card">
            <div class="stat-number">${tasks.filter(t => t.status === 'in-progress').length}</div>
            <div class="stat-label">In Progress</div>
          </div>
          <div class="stat-card">
            <div class="stat-number">${tasks.filter(t => t.status === 'done').length}</div>
            <div class="stat-label">Completed</div>
          </div>
          <div class="stat-card">
            <div class="stat-number">${tasks.filter(t => t.deadline && new Date(t.deadline) < new Date() && t.status !== 'done').length}</div>
            <div class="stat-label">Overdue</div>
          </div>
        </div>
        
        <div class="filters">
          <div class="filter-group">
            <label>Status:</label>
            <select onchange="filterTasks()" id="statusFilter">
              <option value="all">All</option>
              <option value="todo">To Do</option>
              <option value="in-progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </div>
          <div class="filter-group">
            <label>Owner:</label>
            <select onchange="filterTasks()" id="ownerFilter">
              <option value="">All Owners</option>
              ${owners.map(o => `<option value="${o.name}">${o.name}</option>`).join('')}
            </select>
          </div>
          <div class="filter-group">
            <label>Priority:</label>
            <select onchange="filterTasks()" id="priorityFilter">
              <option value="">All</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        
        <div class="task-list" id="taskList">
          ${tasks.length === 0 ? `
            <div class="empty-state">
              <div class="icon">📝</div>
              <h3>No tasks yet</h3>
              <p>Click "+ New Task" to get started</p>
            </div>
          ` : tasks.map(task => renderTask(task)).join('')}
        </div>
      </div>
      
      <!-- Task Modal -->
      <div class="modal-overlay" id="taskModal">
        <div class="modal">
          <h2 id="taskModalTitle">New Task</h2>
          <form id="taskForm" onsubmit="saveTask(event)">
            <input type="hidden" id="taskId" name="id">
            <input type="hidden" id="parentId" name="parent_id">
            <div class="form-group">
              <label>Title *</label>
              <input type="text" id="taskTitle" name="title" required>
            </div>
            <div class="form-group">
              <label>Description</label>
              <textarea id="taskDesc" name="description"></textarea>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Owner</label>
                <select id="taskOwner" name="owner">
                  <option value="">Unassigned</option>
                  ${owners.map(o => `<option value="${o.name}">${o.name}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Priority</label>
                <select id="taskPriority" name="priority">
                  <option value="low">Low</option>
                  <option value="medium" selected>Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>Deadline</label>
              <input type="date" id="taskDeadline" name="deadline">
            </div>
            <div class="form-group">
              <label>Status</label>
              <select id="taskStatus" name="status">
                <option value="todo">To Do</option>
                <option value="in-progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-outline" onclick="closeModal('task')">Cancel</button>
              <button type="submit" class="btn">Save Task</button>
            </div>
          </form>
        </div>
      </div>
      
      <!-- Owner Modal -->
      <div class="modal-overlay" id="ownerModal">
        <div class="modal">
          <h2>Add Team Member</h2>
          <form onsubmit="saveOwner(event)">
            <div class="form-group">
              <label>Name *</label>
              <input type="text" id="ownerName" name="name" required>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-outline" onclick="closeModal('owner')">Cancel</button>
              <button type="submit" class="btn">Add</button>
            </div>
          </form>
        </div>
      </div>
      
      <script>
        function openModal(type, data = {}) {
          if (type === 'task') {
            document.getElementById('taskModalTitle').textContent = data.id ? 'Edit Task' : (data.parent_id ? 'New Subtask' : 'New Task');
            document.getElementById('taskId').value = data.id || '';
            document.getElementById('parentId').value = data.parent_id || '';
            document.getElementById('taskTitle').value = data.title || '';
            document.getElementById('taskDesc').value = data.description || '';
            document.getElementById('taskOwner').value = data.owner || '';
            document.getElementById('taskPriority').value = data.priority || 'medium';
            document.getElementById('taskDeadline').value = data.deadline || '';
            document.getElementById('taskStatus').value = data.status || 'todo';
          }
          document.getElementById(type + 'Modal').classList.add('active');
        }
        
        function closeModal(type) {
          document.getElementById(type + 'Modal').classList.remove('active');
        }
        
        async function saveTask(e) {
          e.preventDefault();
          const form = document.getElementById('taskForm');
          const data = Object.fromEntries(new FormData(form));
          
          const response = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
          });
          
          if (response.ok) {
            location.reload();
          }
        }
        
        async function saveOwner(e) {
          e.preventDefault();
          const name = document.getElementById('ownerName').value;
          
          const response = await fetch('/api/owners', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
          });
          
          if (response.ok) {
            location.reload();
          }
        }
        
        async function toggleTask(id, done) {
          await fetch('/api/tasks/' + id + '/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ done })
          });
          location.reload();
        }
        
        async function deleteTask(id) {
          if (!confirm('Delete this task?')) return;
          await fetch('/api/tasks/' + id, { method: 'DELETE' });
          location.reload();
        }
        
        function editTask(task) {
          openModal('task', task);
        }
        
        function addSubtask(parentId) {
          openModal('task', { parent_id: parentId });
        }
        
        function filterTasks() {
          const status = document.getElementById('statusFilter').value;
          const owner = document.getElementById('ownerFilter').value;
          const priority = document.getElementById('priorityFilter').value;
          
          document.querySelectorAll('.task-card').forEach(card => {
            const cardStatus = card.dataset.status;
            const cardOwner = card.dataset.owner;
            const cardPriority = card.dataset.priority;
            
            let show = true;
            if (status !== 'all' && cardStatus !== status) show = false;
            if (owner && cardOwner !== owner) show = false;
            if (priority && cardPriority !== priority) show = false;
            
            card.style.display = show ? 'block' : 'none';
          });
        }
      </script>
    </body>
    </html>
  `);
});

function renderTask(task) {
  const isOverdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== 'done';
  const isSoon = task.deadline && !isOverdue && (new Date(task.deadline) - new Date()) < 3 * 24 * 60 * 60 * 1000;
  
  const completedSubtasks = task.subtasks?.filter(s => s.status === 'done').length || 0;
  const totalSubtasks = task.subtasks?.length || 0;
  
  return `
    <div class="task-card status-${task.status} priority-${task.priority}" 
         data-status="${task.status}" data-owner="${task.owner || ''}" data-priority="${task.priority}">
      <div class="task-header">
        <div class="task-title">
          <input type="checkbox" ${task.status === 'done' ? 'checked' : ''} 
                 onchange="toggleTask('${task.id}', this.checked)">
          <span style="${task.status === 'done' ? 'text-decoration: line-through; color: #999;' : ''}">${task.title}</span>
        </div>
        <div class="task-actions">
          <button class="action-btn" onclick="addSubtask('${task.id}')">+ Subtask</button>
          <button class="action-btn" onclick="editTask(${JSON.stringify(task).replace(/"/g, '&quot;')})">Edit</button>
          <button class="action-btn" onclick="deleteTask('${task.id}')">🗑</button>
        </div>
      </div>
      ${task.description ? `<div class="task-description">${task.description}</div>` : ''}
      <div class="task-meta">
        ${task.owner ? `<span class="owner-badge">${task.owner}</span>` : ''}
        ${task.deadline ? `<span class="deadline ${isOverdue ? 'overdue' : ''} ${isSoon ? 'soon' : ''}">📅 ${new Date(task.deadline).toLocaleDateString()}</span>` : ''}
        <span>Priority: ${task.priority}</span>
        ${totalSubtasks > 0 ? `<span>✓ ${completedSubtasks}/${totalSubtasks} subtasks</span>` : ''}
      </div>
      ${task.subtasks && task.subtasks.length > 0 ? `
        <div class="subtasks">
          <div class="subtasks-header">
            <span>Subtasks</span>
          </div>
          ${task.subtasks.map(sub => `
            <div class="subtask">
              <input type="checkbox" ${sub.status === 'done' ? 'checked' : ''} 
                     onchange="toggleTask('${sub.id}', this.checked)">
              <span class="subtask-title ${sub.status === 'done' ? 'done' : ''}">${sub.title}</span>
              ${sub.owner ? `<span class="owner-badge" style="font-size: 10px;">${sub.owner}</span>` : ''}
              ${sub.deadline ? `<span class="subtask-meta">📅 ${new Date(sub.deadline).toLocaleDateString()}</span>` : ''}
              <button class="action-btn" onclick="deleteTask('${sub.id}')">🗑</button>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

// API Routes
app.post('/api/tasks', requireAuth, (req, res) => {
  const { id, title, description, owner, deadline, status, priority, parent_id } = req.body;
  
  if (id) {
    // Update existing
    db.prepare(`
      UPDATE tasks SET title = ?, description = ?, owner = ?, deadline = ?, 
      status = ?, priority = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(title, description || null, owner || null, deadline || null, status, priority, id);
  } else {
    // Create new
    const newId = uuidv4();
    db.prepare(`
      INSERT INTO tasks (id, title, description, owner, deadline, status, priority, parent_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newId, title, description || null, owner || null, deadline || null, status || 'todo', priority || 'medium', parent_id || null);
  }
  
  res.json({ success: true });
});

app.post('/api/tasks/:id/toggle', requireAuth, (req, res) => {
  const { done } = req.body;
  const status = done ? 'done' : 'todo';
  db.prepare('UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ? OR parent_id = ?').run(req.params.id, req.params.id);
  res.json({ success: true });
});

app.post('/api/owners', requireAuth, (req, res) => {
  const { name } = req.body;
  const id = uuidv4();
  db.prepare('INSERT INTO owners (id, name) VALUES (?, ?)').run(id, name);
  res.json({ success: true });
});

app.get('/api/tasks', requireAuth, (req, res) => {
  res.json(getAllTasks());
});

app.listen(PORT, () => {
  console.log(`Task Dashboard running on port ${PORT}`);
});
