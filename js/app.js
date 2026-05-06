/* =============================================
   TASKFLOW — APP LOGIC
   Features: Add, Complete, Edit, Delete, Filter,
             LocalStorage, Theme Toggle, Toast
   ============================================= */

'use strict';

// ─── State ────────────────────────────────────────────────────────────────────

let tasks = [];           // Array of task objects
let currentFilter = 'all'; // 'all' | 'active' | 'completed'
let editingTaskId = null;  // ID of the task being edited

// ─── DOM References ───────────────────────────────────────────────────────────

const taskInput         = document.getElementById('task-input');
const addBtn            = document.getElementById('add-btn');
const taskList          = document.getElementById('task-list');
const taskCountEl       = document.getElementById('task-count');
const clearCompletedBtn = document.getElementById('clear-completed-btn');
const emptyState        = document.getElementById('empty-state');
const emptyTitle        = document.getElementById('empty-title');
const emptySubtitle     = document.getElementById('empty-subtitle');
const themeToggle       = document.getElementById('theme-toggle');
const toast             = document.getElementById('toast');

// Modal
const editModal      = document.getElementById('edit-modal');
const editInput      = document.getElementById('edit-input');
const modalSaveBtn   = document.getElementById('modal-save-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');

// Filter tabs
const filterTabs = document.querySelectorAll('.filter-tab');

// ─── Utilities ────────────────────────────────────────────────────────────────

/**
 * Generate a unique ID for each task.
 * @returns {string}
 */
function generateId() {
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Show a brief toast notification.
 * @param {string} message
 */
let toastTimer = null;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ─── Persistence ──────────────────────────────────────────────────────────────

/**
 * Save current tasks and theme to localStorage.
 */
function saveTasks() {
  localStorage.setItem('taskflow_tasks', JSON.stringify(tasks));
}

/**
 * Load tasks from localStorage.
 */
function loadTasks() {
  try {
    const stored = localStorage.getItem('taskflow_tasks');
    const parsed = stored ? JSON.parse(stored) : [];
    // BUG FIX: guard against corrupted storage that isn't an array
    tasks = Array.isArray(parsed) ? parsed : [];
  } catch {
    tasks = [];
  }
}

/**
 * Save theme preference to localStorage.
 * @param {string} theme - 'dark' | 'light'
 */
function saveTheme(theme) {
  localStorage.setItem('taskflow_theme', theme);
}

/**
 * Load and apply the stored theme.
 */
function loadTheme() {
  const stored = localStorage.getItem('taskflow_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', stored);
}

// ─── Theme Toggle ─────────────────────────────────────────────────────────────

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  saveTheme(next);
  showToast(next === 'dark' ? '🌙 Dark mode on' : '☀️ Light mode on');
});

// ─── Render ───────────────────────────────────────────────────────────────────

/**
 * Get the filtered list of tasks based on currentFilter.
 * @returns {Array}
 */
function getFilteredTasks() {
  switch (currentFilter) {
    case 'active':    return tasks.filter(t => !t.completed);
    case 'completed': return tasks.filter(t =>  t.completed);
    default:          return tasks;
  }
}

/**
 * Build a single task <li> element.
 * @param {Object} task
 * @returns {HTMLElement}
 */
function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = `task-item${task.completed ? ' completed' : ''}`;
  li.dataset.id = task.id;
  // ACCESSIBILITY: <ul role="list"> already implies listitem; keep explicit role
  // so VoiceOver on Safari also picks it up correctly.
  li.setAttribute('role', 'listitem');

  // Checkbox
  const checkboxWrapper = document.createElement('div');
  checkboxWrapper.className = 'task-checkbox-wrapper';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-checkbox';
  checkbox.checked = task.completed;
  checkbox.id = `checkbox-${task.id}`;
  checkbox.setAttribute(
    'aria-label',
    `Mark "${task.text}" as ${task.completed ? 'incomplete' : 'complete'}`
  );
  checkbox.addEventListener('change', () => toggleTask(task.id));

  checkboxWrapper.appendChild(checkbox);

  // Task Text — no extra aria-label; the checkbox label already names the task.
  // ACCESSIBILITY FIX: removed redundant aria-label that duplicated screen-reader output.
  const span = document.createElement('span');
  span.className = 'task-text';
  span.textContent = task.text; // textContent is XSS-safe (vs innerHTML)
  span.setAttribute('aria-hidden', 'true'); // checkbox label is the spoken text

  // Actions
  const actions = document.createElement('div');
  actions.className = 'task-actions';
  // ACCESSIBILITY: group is decorative to AT since each button already has aria-label
  actions.setAttribute('aria-hidden', 'false');

  const editBtn = document.createElement('button');
  editBtn.className = 'task-action-btn task-action-btn--edit';
  editBtn.setAttribute('aria-label', `Edit task: ${task.text}`);
  editBtn.title = 'Edit task';
  editBtn.id = `edit-${task.id}`;
  editBtn.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>`;
  editBtn.addEventListener('click', () => openEditModal(task.id));

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'task-action-btn task-action-btn--delete';
  deleteBtn.setAttribute('aria-label', `Delete task: ${task.text}`);
  deleteBtn.title = 'Delete task';
  deleteBtn.id = `delete-${task.id}`;
  deleteBtn.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
      <path d="M10 11v6M14 11v6"/>
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
    </svg>`;
  deleteBtn.addEventListener('click', () => deleteTask(task.id));

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  li.appendChild(checkboxWrapper);
  li.appendChild(span);
  li.appendChild(actions);

  return li;
}

/**
 * Re-render the full task list and update UI counters.
 */
function render() {
  const filtered = getFilteredTasks();

  // PERFORMANCE: use a DocumentFragment to batch DOM inserts (single reflow)
  taskList.innerHTML = '';
  const fragment = document.createDocumentFragment();
  filtered.forEach(task => fragment.appendChild(createTaskElement(task)));
  taskList.appendChild(fragment);

  // Update counter (always counts ALL active tasks, not just filtered)
  const activeCount = tasks.filter(t => !t.completed).length;
  taskCountEl.textContent = activeCount === 1
    ? '1 task remaining'
    : `${activeCount} tasks remaining`;

  // Show/hide "Clear Completed" button
  const hasCompleted = tasks.some(t => t.completed);
  clearCompletedBtn.style.visibility = hasCompleted ? 'visible' : 'hidden';

  // BUG FIX: the original called removeAttribute twice before the if-branch.
  // Now we set the correct state in one place.
  const isEmpty = filtered.length === 0;

  if (isEmpty) {
    emptyState.removeAttribute('aria-hidden');
    if (tasks.length === 0) {
      emptyTitle.textContent = 'All clear!';
      emptySubtitle.textContent = 'Add a task above to get started.';
    } else if (currentFilter === 'active') {
      emptyTitle.textContent = 'No active tasks!';
      emptySubtitle.textContent = "You've completed everything. 🎉";
    } else if (currentFilter === 'completed') {
      emptyTitle.textContent = 'No completed tasks yet.';
      emptySubtitle.textContent = 'Complete a task to see it here.';
    }
  } else {
    emptyState.setAttribute('aria-hidden', 'true');
  }
}

// ─── Task Operations ──────────────────────────────────────────────────────────

/**
 * Add a new task from the input field.
 */
function addTask() {
  const text = taskInput.value.trim();
  if (!text) {
    // Shake the input on empty submit
    taskInput.classList.add('shake');
    taskInput.addEventListener('animationend', () => taskInput.classList.remove('shake'), { once: true });
    taskInput.focus();
    return;
  }

  const task = {
    id: generateId(),
    text,
    completed: false,
    createdAt: Date.now(),
  };

  tasks.unshift(task); // Add to the top
  taskInput.value = '';
  taskInput.focus();

  saveTasks();
  render();
  showToast('✅ Task added');
}

/**
 * Toggle a task's completed state.
 * @param {string} id
 */
function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  task.completed = !task.completed;
  saveTasks();
  render();

  showToast(task.completed ? '🎉 Task completed!' : '↩️ Task reopened');
}

/**
 * Delete a task with an exit animation.
 * @param {string} id
 */
function deleteTask(id) {
  const li = taskList.querySelector(`[data-id="${id}"]`);

  if (li) {
    li.classList.add('removing');
    li.addEventListener('animationend', () => {
      tasks = tasks.filter(t => t.id !== id);
      saveTasks();
      render();
    }, { once: true });
  } else {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    render();
  }

  showToast('🗑️ Task deleted');
}

/**
 * Delete all completed tasks.
 */
function clearCompleted() {
  const completedCount = tasks.filter(t => t.completed).length;
  if (completedCount === 0) return;

  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  render();
  showToast(`🧹 Cleared ${completedCount} completed task${completedCount > 1 ? 's' : ''}`);
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────

/**
 * Open the edit modal pre-filled with task text.
 * @param {string} id
 */
// ACCESSIBILITY: track which element opened the modal so we can restore focus on close
let _modalOpenerEl = null;

// ACCESSIBILITY: constrain Tab key inside the modal (focus trap)
const MODAL_FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
function trapFocus(e) {
  const focusable = [...editModal.querySelectorAll(MODAL_FOCUSABLE)];
  const first = focusable[0];
  const last  = focusable[focusable.length - 1];
  if (e.key !== 'Tab') return;
  if (e.shiftKey) {
    if (document.activeElement === first) { e.preventDefault(); last.focus(); }
  } else {
    if (document.activeElement === last)  { e.preventDefault(); first.focus(); }
  }
}

function openEditModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  editingTaskId = id;
  // Remember what triggered the modal so we can restore focus when it closes
  _modalOpenerEl = document.getElementById(`edit-${id}`);

  editInput.value = task.text;
  editModal.setAttribute('aria-hidden', 'false');
  editModal.classList.add('open');
  editModal.addEventListener('keydown', trapFocus);

  // Focus the textarea after the CSS transition (50 ms is enough)
  setTimeout(() => {
    editInput.focus();
    const len = editInput.value.length;
    editInput.setSelectionRange(len, len);
  }, 50);
}

/**
 * Close the edit modal and restore focus to its trigger.
 */
function closeEditModal() {
  editModal.classList.remove('open');
  editModal.setAttribute('aria-hidden', 'true');
  editModal.removeEventListener('keydown', trapFocus);
  editingTaskId = null;

  // ACCESSIBILITY FIX: return focus to the element that opened the modal
  if (_modalOpenerEl) {
    _modalOpenerEl.focus();
    _modalOpenerEl = null;
  }
}

/**
 * Save the edited task text.
 */
function saveEdit() {
  const newText = editInput.value.trim();
  if (!newText) {
    editInput.focus();
    return;
  }

  const task = tasks.find(t => t.id === editingTaskId);
  if (task) {
    task.text = newText;
    saveTasks();
    render();
    showToast('✏️ Task updated');
  }

  closeEditModal();
}

// Modal events
modalSaveBtn.addEventListener('click', saveEdit);
modalCancelBtn.addEventListener('click', closeEditModal);

// Close modal on backdrop click
editModal.addEventListener('click', (e) => {
  if (e.target === editModal) closeEditModal();
});

// Save on Ctrl+Enter / Cmd+Enter inside textarea
editInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    saveEdit();
  }
  if (e.key === 'Escape') {
    closeEditModal();
  }
});

// ─── Filters ──────────────────────────────────────────────────────────────────

filterTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    currentFilter = tab.dataset.filter;

    // Update ARIA and active class
    filterTabs.forEach(t => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');

    render();
  });
});

// ─── Input Events ─────────────────────────────────────────────────────────────

addBtn.addEventListener('click', addTask);

taskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addTask();
  }
});

clearCompletedBtn.addEventListener('click', clearCompleted);

// ─── Keyboard: Global Escape ──────────────────────────────────────────────────

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && editModal.classList.contains('open')) {
    closeEditModal();
  }
});

// PERFORMANCE: Shake animation moved to style.css — no runtime style injection needed.

// ─── Init ─────────────────────────────────────────────────────────────────────

(function init() {
  loadTheme();
  loadTasks();
  render();

  // Auto-focus input on load
  taskInput.focus();
})();
