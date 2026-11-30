// Configuración de la API
//console.info(appurl)
const API_CONFIG = {
    BASE_URL: appurl + '/backend/api',
    ENDPOINTS: {
        VISITORS: '/visitors.php',
        REPORTS: '/reports.php',
        EMPLOYEES: '/visitors.php?action=get_employees',
        EMPLOYEES_MGMT: '/employees.php',
        ACCESS_AREAS: '/access_areas.php',
        CONTROL_LISTS: '/control_lists.php',
        LOGIN: '/auth.php?action=login',
        LOGOUT: '/auth.php?action=logout',
        AUTH: '/auth.php',
        SETTINGS: '/settings.php',
        USERS: '/users.php',
        EXTERNAL: '/external.php'
    }
};


// Estado de la aplicación
const AppState = {
    isLoggedIn: false,
    currentUser: null,
    token: localStorage.getItem('auth_token') || null,
    settings: {},
    employees: [],
    visitors: [],
    currentView: 'registro'
};

// Clase principal de la aplicación
class VisitorManagementApp {
    constructor() {
        this.api = new ApiService();
        this.init();
    }

    async init() {
        // Verificar autenticación
        await this.checkAuth();

        // Inicializar componentes
        this.initNavigation();
        this.initForms();
        this.initEventListeners();
        this.initPaginators();

        // Cargar datos iniciales
        if (AppState.isLoggedIn) {
            await this.loadInitialData();
            this.startAutoRefresh();
        }

        // Actualizar hora
        this.updateCurrentTime();
        setInterval(() => this.updateCurrentTime(), 60000);
    }

    async checkAuth() {
        if (AppState.token) {
            try {
                // Verificar token con el servidor
                const response = await this.api.request(
                    `${API_CONFIG.ENDPOINTS.AUTH}?action=verify`,
                    'POST',
                    { token: AppState.token }
                );

                if (response.success) {
                    AppState.isLoggedIn = true;
                    AppState.currentUser = response.user;
                    this.showAppContent();
                    if (AppState.currentUser.role != 'admin') {
                        document.getElementById("btnReportes").classList.add('hidden');
                        document.getElementById("btnConfiguracion").classList.add('hidden');
                    } else {
                        document.getElementById("btnReportes").classList.remove('hidden');
                        document.getElementById("btnConfiguracion").classList.remove('hidden');
                    }
                } else {
                    this.showLoginScreen();
                }
            } catch (error) {
                this.showLoginScreen();
            }
        } else {
            this.showLoginScreen();
        }
    }

    async login(username, password) {
        try {
            const response = await this.api.request(
                API_CONFIG.ENDPOINTS.LOGIN,
                'POST',
                { username, password }
            );

            if (response.success) {
                AppState.isLoggedIn = true;
                AppState.currentUser = response.user;
                AppState.token = response.token;

                // Guardar token
                localStorage.setItem('auth_token', response.token);

                // Mostrar contenido de la aplicación
                this.showAppContent();
                if (AppState.currentUser.role != 'admin') {
                    document.getElementById("btnReportes").classList.add('hidden');
                    document.getElementById("btnConfiguracion").classList.add('hidden');
                } else {
                    document.getElementById("btnReportes").classList.remove('hidden');
                    document.getElementById("btnConfiguracion").classList.remove('hidden');
                }
                await this.loadInitialData();

                this.showNotification('Inicio de sesión exitoso', 'success');
            } else {
                this.showNotification(response.message || 'Credenciales incorrectas', 'error');
            }
        } catch (error) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    logout() {
        AppState.isLoggedIn = false;
        AppState.currentUser = null;
        AppState.token = null;

        localStorage.removeItem('auth_token');
        this.showLoginScreen();

        this.showNotification('Sesión cerrada exitosamente', 'success');
    }

    showLoginScreen() {
        document.getElementById('loginScreen').classList.remove('hidden');
        document.getElementById('appContent').classList.add('hidden');
    }

    showAppContent() {
        document.getElementById('loginScreen').classList.add('hidden');
        document.getElementById('appContent').classList.remove('hidden');
        document.getElementById('currentUser').textContent = AppState.currentUser?.full_name || 'Usuario';
        this.switchView('registro');
    }

    // Navegación
    initNavigation() {
        const views = [/*'dashboard', */'registro', 'listado', 'reportes', 'configuracion'];

        views.forEach(view => {
            const button = document.getElementById(`btn${view.charAt(0).toUpperCase() + view.slice(1)}`);
            if (button) {
                button.addEventListener('click', () => this.switchView(view));
            }
        });

        // Botón de logout
        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());
    }

    switchView(view) {
        // Ocultar todas las vistas
        const views = [/*'dashboard',*/ 'registro', 'listado', 'reportes', 'configuracion'];
        views.forEach(v => {
            document.getElementById(`${v}Content`).classList.add('hidden');
            document.getElementById(`btn${v.charAt(0).toUpperCase() + v.slice(1)}`)?.classList.remove('active');
        });

        // Mostrar vista seleccionada
        document.getElementById(`${view}Content`).classList.remove('hidden');
        document.getElementById(`btn${view.charAt(0).toUpperCase() + view.slice(1)}`)?.classList.add('active');

        AppState.currentView = view;

        // Cargar datos específicos de la vista
        switch (view) {
            case 'registro':
                this.loadDashboardData();
                this.loadEmployeesForForm();
                this.loadAccessAreasForForm();
                break;
            case 'listado':
                this.loadCurrentVisitors();
                break;
            case 'reportes':
                this.loadReportFilters();
                break;
            case 'configuracion':
                this.loadSettings();
                this.loadUsers();
                this.loadEmployeesAdmin();
                this.loadAccessAreasAdmin();
                this.loadControlList();
                break;
        }
    }

    // Formularios
    initForms() {
        // Formulario de login
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;
            this.login(username, password);
        });

        // Formulario de registro de visitante
        document.getElementById('visitorForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.registerVisitor();
        });

        // Limpiar formulario
        document.getElementById('clearForm').addEventListener('click', () => {
            document.getElementById('visitorForm').reset();
            document.getElementById("foto").src = "";
            this.updateBadgePreview();
        });

        // Check-in rápido
        /*document.getElementById('quickCheckin').addEventListener('click', () => {
            this.showQuickCheckinModal();
        });*/

        // Registrar salida
        document.getElementById('registerExit').addEventListener('click', () => {
            this.registerExit();
        });

        // Buscar visitante

        document.getElementById('searchVisitor').addEventListener('input', () => {
            this.searchVisitor();
        });
        document.getElementById('visitorId').addEventListener('input', (e) => {
            this.handleCIInput(e.target.value);
        });
        document.getElementById('visitorId').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const val = e.target.value;
                if (/^[aA]/.test(val) || val.toUpperCase().includes('CI:')) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            }
        });


        // Generar reporte
        document.getElementById('generateReport').addEventListener('click', () => {
            this.generateReport();
        });

        // Actualizar vista previa del gafete
        /*const formInputs = document.querySelectorAll('#visitorForm input, #visitorForm select, #visitorForm textarea');
        formInputs.forEach(input => {
            input.addEventListener('input', () => this.updateBadgePreview());
            input.addEventListener('change', () => this.updateBadgePreview());
        });*/

        // Configuración de tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tabId = e.target.dataset.tab;
                this.switchTab(tabId);
            });
        });
    }

    initEventListeners() {
        // Evento global para escáner SUNMI (código de barras PDF417 o multilínea)
        let scanBuffer = '';
        let lastKeyTime = 0;
        let scanTimer = null;
        let isScanning = false;

        document.addEventListener('keydown', (e) => {
            const now = Date.now();
            
            // Si pasa mucho tiempo, es una nueva secuencia (aumentado a 200ms para soportar demoras entre líneas del escáner)
            if (now - lastKeyTime > 200) {
                scanBuffer = '';
                isScanning = false;
            }
            lastKeyTime = now;

            // Ignorar si el usuario está escribiendo de forma normal
            if (scanBuffer === '' && e.key.length === 1) {
                const char = e.key.toLowerCase();
                // Empezar a sospechar si coincide con prefijo de carnet cubano
                if (char === 'a' || char === 'n' || char === 'c' || char === 'f') {
                    scanBuffer = e.key;
                    return;
                }
            }

            if (scanBuffer !== '') {
                const bufferLower = scanBuffer.toLowerCase();
                
                // Descartar si el patrón se rompe
                if (bufferLower === 'a' && e.key.length === 1 && !/^\d$/.test(e.key)) {
                    scanBuffer = '';
                    isScanning = false;
                    return;
                }
                if (bufferLower === 'n' && e.key.length === 1 && e.key !== ':') {
                    scanBuffer = '';
                    isScanning = false;
                    return;
                }
                if (bufferLower === 'f' && e.key.length === 1 && e.key.toLowerCase() !== 'v') {
                    scanBuffer = '';
                    isScanning = false;
                    return;
                }
                if (bufferLower === 'fv' && e.key.length === 1 && e.key !== ':') {
                    scanBuffer = '';
                    isScanning = false;
                    return;
                }
                if (bufferLower === 'c' && e.key.length === 1 && e.key.toLowerCase() !== 'i') {
                    scanBuffer = '';
                    isScanning = false;
                    return;
                }
                if (bufferLower === 'ci' && e.key.length === 1 && e.key !== ':') {
                    scanBuffer = '';
                    isScanning = false;
                    return;
                }

                // Si se confirma el inicio del escaneo rápido, activamos la captura
                if (!isScanning) {
                    const tempBuffer = scanBuffer + e.key;
                    const tempLower = tempBuffer.toLowerCase();
                    if (/^a\d/.test(tempLower) || /^(n:|a:|fv:|ci:)/.test(tempLower)) {
                        isScanning = true;
                        
                        // Limpiar el prefijo residual de forma segura (evita TypeError si el elemento no tiene value)
                        if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
                            const val = document.activeElement.value;
                            if (val && typeof val === 'string' && (val.endsWith('N') || val.endsWith('n') || val.endsWith('A') || val.endsWith('a') || val.endsWith('C') || val.endsWith('c') || val.endsWith('F') || val.endsWith('f'))) {
                                document.activeElement.value = val.slice(0, -1);
                            }
                        }
                    }
                }

                if (isScanning) {
                    e.preventDefault();
                    e.stopPropagation();
                }

                if (e.key === 'Enter') {
                    scanBuffer += '\n';
                } else if (e.key.length === 1) {
                    scanBuffer += e.key;
                }

                if (scanTimer) clearTimeout(scanTimer);
                
                scanTimer = setTimeout(() => {
                    if (isScanning && scanBuffer.length > 8) {
                        this.processScannedData(scanBuffer);
                    }
                    scanBuffer = '';
                    isScanning = false;
                }, 200); // Aumentado a 200ms para dar tiempo a acumular todo el bloque de datos
            }
        });

        // Eventos globales
        document.getElementById('refreshActivity')?.addEventListener('click', () => this.loadDashboardData());
        document.getElementById('refreshCurrentList')?.addEventListener('click', () => this.loadCurrentVisitors());

        // Modal de check-in rápido
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('quickCheckinModal').classList.remove('active');
            });
        });

        document.getElementById('confirmQuickCheckin')?.addEventListener('click', () => {
            this.processQuickCheckin();
        });

        // Validación de código de salida
        const exitCodeInput = document.getElementById('exitVisitorCode');
        if (exitCodeInput) {
            exitCodeInput.addEventListener('input', (e) => {
                this.validateExitCode(e.target.value);
            });
        }

        // Periodo personalizado en reportes
        const reportPeriod = document.getElementById('reportPeriod');
        if (reportPeriod) {
            reportPeriod.addEventListener('change', (e) => {
                const customRange = document.getElementById('customDateRange');
                if (e.target.value === 'custom') {
                    customRange.classList.remove('hidden');
                } else {
                    customRange.classList.add('hidden');
                }
            });
        }

        const saveSettingsBtn = document.getElementById('saveSettings');
        if (saveSettingsBtn) saveSettingsBtn.addEventListener('click', () => this.saveSettings());

        // Exportar evacuación
        document.getElementById('exportEvacuationExcel')?.addEventListener('click', () => this.exportEvacuation('excel'));
        document.getElementById('exportEvacuationPDF')?.addEventListener('click',  () => this.exportEvacuation('pdf'));

        // Exportar reporte
        document.getElementById('exportReportExcel')?.addEventListener('click', () => this.exportCurrentReport('excel'));
        document.getElementById('exportReportPDF')?.addEventListener('click',  () => this.exportCurrentReport('pdf'));

        // Admin tabs
        document.querySelectorAll('.admin-tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.currentTarget.dataset.adminTab;
                document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.admin-tab-content').forEach(c => c.classList.remove('active'));
                e.currentTarget.classList.add('active');
                document.getElementById(`admin-tab-${tab}`)?.classList.add('active');
            });
        });

        // CRUD: Usuarios
        document.getElementById('addUser')?.addEventListener('click', () => this.openUserModal());
        document.getElementById('saveUserBtn')?.addEventListener('click', () => this.saveUser());

        // CRUD: Empleados
        document.getElementById('addEmployee')?.addEventListener('click', () => this.openEmployeeModal());
        document.getElementById('saveEmployeeBtn')?.addEventListener('click', () => this.saveEmployee());

        // CRUD: Locales
        document.getElementById('addAccessArea')?.addEventListener('click', () => this.openAccessAreaModal());
        document.getElementById('saveAccessAreaBtn')?.addEventListener('click', () => this.saveAccessArea());

        // CRUD: Lista de Control
        document.getElementById('addControlEntry')?.addEventListener('click', () => this.openControlListModal());
        document.getElementById('saveControlListBtn')?.addEventListener('click', () => this.saveControlListEntry());

        // Cerrar modales con data-modal
        document.querySelectorAll('[data-modal]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const modalId = e.currentTarget.dataset.modal;
                if (modalId) document.getElementById(modalId)?.classList.remove('active');
            });
        });
    }

    switchTab(tabId) {
        // Ocultar todos los tabs
        document.querySelectorAll('.tab-content').forEach(tab => {
            tab.classList.remove('active');
        });

        // Desactivar todos los botones
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });

        // Activar tab seleccionado
        const tabContent = document.getElementById(`tab-${tabId}`);
        const tabButton = document.querySelector(`[data-tab="${tabId}"]`);

        if (tabContent) tabContent.classList.add('active');
        if (tabButton) tabButton.classList.add('active');
    }

    // Carga de datos
    async loadInitialData() {
        try {
            // Cargar empleados
            await this.loadEmployees();

            // Cargar dashboard
            await this.loadDashboardData();

            // Cargar configuración
            await this.loadSettings();

        } catch (error) {
            console.error('Error cargando datos iniciales:', error);
            this.showNotification('Error al cargar datos iniciales', 'error');
        }
    }

    async loadEmployees() {
        try {
            const employees = await this.api.getEmployees();
            AppState.employees = employees;

            // Actualizar select de empleados en el formulario
            const select = document.getElementById('employeeToVisit');
            if (select) {
                select.innerHTML = '<option value="">Seleccione un empleado</option>';

                employees.forEach(employee => {
                    const option = document.createElement('option');
                    option.value = employee.id;
                    option.textContent = `${employee.name} - ${employee.department}`;
                    select.appendChild(option);
                });
            }

            // También actualizar otros selects que necesiten empleados
            const searchSelect = document.getElementById('searchEmployee');
            if (searchSelect) {
                searchSelect.innerHTML = '<option value="">Todos los empleados</option>';
                employees.forEach(employee => {
                    const option = document.createElement('option');
                    option.value = employee.id;
                    option.textContent = employee.name;
                    searchSelect.appendChild(option);
                });
            }

        } catch (error) {
            console.error('Error cargando empleados:', error);
        }
    }

    loadEmployeesForForm() {
        // Actualizar select de empleados en el formulario de registro
        const select = document.getElementById('employeeToVisit');
        if (select && select.children.length <= 1) { // Solo tiene la opción por defecto
            this.loadEmployees();
        }
    }

    async loadDashboardData() {
        try {
            // Obtener estadísticas
            const stats = await this.api.getVisitorStats();
            this.updateDashboardStats(stats);

            // Obtener actividad reciente
            if (this.recentActivityPager) {
                await this.recentActivityPager.load();
            }

            // Actualizar gráfico
            // this.updateChart();

            // Actualizar contador del footer
            this.updateFooterStats(stats);

        } catch (error) {
            console.error('Error cargando datos del dashboard:', error);
        }
    }

    async loadCurrentVisitors() {
        if (this.activeVisitorsPager) {
            await this.activeVisitorsPager.load();
        }
    }
    async loadUsers() {
        try {
            const users = await this.api.getUsers();

        } catch (error) {
            console.error('Error cargando usuarios  :', error);
        }
    }
    async loadSettings() {
        try {
            const settings = await this.api.getSettings();
            AppState.settings = settings;
            this.updateSettingsForm(settings.data);
        } catch (error) {
            console.error('Error cargando configuración:', error);
        }
    }

    async loadReportFilters() {
        // Cargar filtros para reportes
        if (AppState.employees.length === 0) {
            await this.loadEmployees();
        }
    }

    // Funcionalidades principales
    async registerVisitor() {
        const formData = {
            full_name: document.getElementById('visitorName').value,
            identification_number: document.getElementById('visitorId').value,
            company: document.getElementById('visitorCompany').value || '',
            //  email: document.getElementById('visitorEmail').value || '',
            visit_purpose: document.getElementById('visitPurpose').value,
            employee_to_visit: parseInt(document.getElementById('employeeToVisit').value),
            access_area_id: parseInt(document.getElementById('accessAreaId').value) || null,
            notes: document.getElementById('additionalNotes').value,
            // send_notification: document.getElementById('sendNotification')?.checked || false
        };

        try {
            const result = await this.api.registerVisitor(formData);

            if (result.success) {
                this.showNotification(`Visitante registrado exitosamente. Código: ${result.data.visitor_code}`, 'success');

                // Actualizar vista previa del gafete
                this.updateBadgePreviewWithData(result.data);

                // Actualizar dashboard y listas
                await this.loadDashboardData();
                await this.loadCurrentVisitors();

                // Cambiar a vista de listado
                this.switchView('registro');

                // repear formulario
                document.getElementById('visitorForm').reset();
                document.getElementById("foto").src = '';

            } else {
                this.showNotification(result.message || 'Error al registrar visitante', 'error');
            }
        } catch (error) {
            this.showNotification('Error de conexión con el servidor', 'error');
        }
    }

    async registerExit() {
        const visitorCode = document.getElementById('exitVisitorCode').value.trim().toUpperCase();
        const exitNotes = document.getElementById('exitNotes').value;
        const exitMethod = document.getElementById('exitMethod').value;

        if (!visitorCode) {
            this.showNotification('Por favor ingrese un código de visitante', 'error');
            return;
        }

        try {
            const result = await this.api.checkOutVisitor(visitorCode, exitNotes, exitMethod);

            if (result.success) {
                this.showNotification(`Salida registrada para ${result.data.full_name}`, 'success');

                // Limpiar formulario
                document.getElementById('exitVisitorCode').value = '';
                document.getElementById('exitNotes').value = '';
                document.getElementById('exitVisitorDetails').style.display = 'none';
                document.getElementById('registerExit').disabled = true;

                // Actualizar dashboard y listas
                await this.loadDashboardData();
                await this.loadCurrentVisitors();

            } else {
                this.showNotification(result.message || 'Error al registrar salida', 'error');
            }
        } catch (error) {
            this.showNotification('Error de conexión con el servidor', 'error');
        }
    }

    async validateExitCode(code) {
        if (code.length >= 8) {
            try {
                const visitor = await this.api.getVisitorByCode(code);
                let visitorData = visitor.data;
                if (visitorData && visitorData.status === 'active') {
                    // Mostrar detalles del visitante
                    document.getElementById('exitVisitorName').textContent = visitorData.full_name;
                    document.getElementById('exitVisitorCompany').textContent = visitorData.company || 'N/A';
                    document.getElementById('exitCheckInTime').textContent = this.formatDateTime(visitorData.check_in_time);
                    document.getElementById('exitEmployee').textContent = visitorData.employee_name || 'N/A';
                    document.getElementById('exitVisitorDetails').style.display = 'block';
                    document.getElementById('registerExit').disabled = false;
                } else {
                    this.showNotification('Código inválido o visitante ya salió', 'warning');
                    document.getElementById('exitVisitorDetails').style.display = 'none';
                    document.getElementById('registerExit').disabled = true;
                }
            } catch (error) {
                console.error('Error validando código:', error);
            }
        } else {
            document.getElementById('exitVisitorDetails').style.display = 'none';
            document.getElementById('registerExit').disabled = true;
        }
    }
    async buscarVisitante() {
        try {
            const CI = document.getElementById('visitorId').value;
            if (CI.length < 11) {
                return;
            }
            const response = await this.api.getVisitor(CI);


            if (response.success) {
                let data = response.data[0];
                let full_name = data?.primer_nombre + " " + ((data.segundo_nombre) ? (data.segundo_nombre + " ") : "") + data.primer_apellido + " " + data.segundo_apellido;
                document.getElementById("visitorName").value = full_name;
                document.getElementById("foto").src = data.foto;
                this.showNotification('Carga de la FUC exitosa', 'success');
            } else {
                this.showNotification(response.message || 'Credenciales incorrectas', 'error');
            }
        } catch (error) {
            this.showNotification('Error de conexión', 'error');
        }


    }
    async searchVisitor() {
        const searchTerm = document.getElementById('searchVisitor').value.trim();
        const searchDate = document.getElementById('searchDate').value;
        const searchEmployee = document.getElementById('searchEmployee').value;

        if (searchTerm.length < 2 && !searchDate && !searchEmployee) {
            this.showSearchResults([]);
            return;
        }

        try {
            const filters = {};
            if (searchTerm) filters.search = searchTerm;
            if (searchDate) filters.date = searchDate;
            if (searchEmployee) filters.employee = searchEmployee;

            const results = await this.api.getVisitors(filters);
            const list = Array.isArray(results) ? results : (results && results.data ? results.data : []);
            this.showSearchResults(list.slice(0, 10)); // Limitar a 10 resultados
        } catch (error) {
            console.error('Error buscando visitantes:', error);
        }
    }
    async searchCurrentVisitors() {
        try {
            const filters = {
                search: document.getElementById('searchCurrentVisitors').value.trim(),
                'status': 'active'
            };
            const activeVisitors = await this.api.getVisitors(filters);
            const activeList = Array.isArray(activeVisitors) ? activeVisitors : (activeVisitors && activeVisitors.data ? activeVisitors.data : []);
            this.updateCurrentVisitorsList(activeList);
        } catch (error) {
            console.error('Error cargando visitantes actuales:', error);
        }
    }

    showSearchResults(results) {
        const container = document.getElementById('searchResults');

        if (!container) return;

        if (results.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <p>No se encontraron resultados</p>
                </div>
            `;
            return;
        }

        const html = results.map(visitor => `
            <div class="visitor-item">
                <div class="visitor-info">
                    <h4>${visitor.full_name} 
                        <span class="badge badge-primary">${visitor.visitor_code}</span>
                    </h4>
                    <p>${visitor.company || 'Sin empresa'} | ${visitor.visit_purpose}</p>
                    <p><small>${this.formatDateTime(visitor.check_in_time)} 
                        ${visitor.check_out_time ? `- Salida: ${this.formatDateTime(visitor.check_out_time)}` : ''}
                    </small></p>
                </div>
                <div class="visitor-status ${visitor.status === 'active' ? 'status-active' : 'status-checked-out'}">
                    ${visitor.status === 'active' ? 'ACTIVO' : 'FINALIZADA'}
                </div>
            </div>
        `).join('');

        container.innerHTML = html;
    }

    async generateReport() {
        const period = document.getElementById('reportPeriod').value;
        const reportType = document.getElementById('reportType').value;
        //const format = document.getElementById('reportFormat').value;
        //const sort = document.getElementById('reportSort').value;
        const includeInactive = document.getElementById('includeInactive')?.checked || true;

        let startDate, endDate;
        const today = new Date();

        // Calcular fechas según el período
        switch (period) {
            case 'today':
                startDate = endDate = today.toLocaleString("en-CA").split(',')[0];
                break;
            case 'yesterday':
                const yesterday = new Date(today);
                yesterday.setDate(yesterday.getDate() - 1);
                startDate = endDate = yesterday.toLocaleString("en-CA").split(',')[0];
                break;
            case 'week':
                const firstDay = new Date(today.setDate(today.getDate() - today.getDay() + 1));
                startDate = firstDay.toLocaleString("en-CA").split(',')[0];
                endDate = new Date().toLocaleString("en-CA").split(',')[0];
                break;
            case 'last_week':
                const lastWeek = new Date(today);
                lastWeek.setDate(lastWeek.getDate() - 7);
                const firstDayLastWeek = new Date(lastWeek.setDate(lastWeek.getDate() - lastWeek.getDay() + 1));
                const lastDayLastWeek = new Date(firstDayLastWeek);
                lastDayLastWeek.setDate(lastDayLastWeek.getDate() + 6);
                startDate = firstDayLastWeek.toLocaleString("en-CA").split(',')[0];
                endDate = lastDayLastWeek.toLocaleString("en-CA").split(',')[0];
                break;
            case 'month':
                startDate = new Date(today.getFullYear(), today.getMonth(), 1)
                    .toLocaleString("en-CA").split(',')[0];
                endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0)
                    .toLocaleString("en-CA").split(',')[0];
                break;
            case 'last_month':
                const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                startDate = lastMonth.toLocaleString("en-CA").split(',')[0];
                endDate = new Date(today.getFullYear(), today.getMonth(), 0)
                    .toLocaleString("en-CA").split(',')[0];
                break;
            case 'custom':
                startDate = document.getElementById('startDate').value;
                endDate = document.getElementById('endDate').value;
                if (!startDate || !endDate) {
                    this.showNotification('Por favor ingrese ambas fechas', 'warning');
                    return;
                }
                break;
            default:
                startDate = new Date(today.getFullYear(), 0, 1).toLocaleString("en-CA").split(',')[0];
                endDate = today.toLocaleString("en-CA").split(',')[0];
        }

        try {
            const report = await this.api.generateReport({
                start_date: startDate,
                end_date: endDate,
                report_type: reportType,
                // format: format,
                //sort: sort,
                include_inactive: includeInactive
            });

            this.displayReportResults(report, {
                startDate,
                endDate,
                reportType,
                //format
            });

        } catch (error) {
            this.showNotification('Error generando reporte', 'error');
        }
    }

    displayReportResults(report, params) {
        const reportData = document.getElementById('reportData');
        const reportMeta = document.getElementById('reportMeta');

        if (!reportData || !reportMeta) return;

        if (!report.success || !report.data) {
            reportData.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>Error al generar el reporte</p>
                </div>
            `;
            document.getElementById('exportReportExcel')?.setAttribute('disabled', 'true');
            document.getElementById('exportReportPDF')?.setAttribute('disabled', 'true');
            return;
        }

        // Guardar datos de exportación y habilitar botones
        this.currentReport = report.data;
        this.currentReportType = params.reportType;
        document.getElementById('exportReportExcel')?.removeAttribute('disabled');
        document.getElementById('exportReportPDF')?.removeAttribute('disabled');

        reportMeta.innerHTML = `
            <span>Período: ${params.startDate} a ${params.endDate}</span>
            <span> | Tipo: ${params.reportType}</span>
        `;

        let html = '';

        if (params.reportType === 'summary') {
            //  html = this.generateSummaryReport(report.data);
            let suma = 0;
            report.data.forEach(item => {
                suma += item.count;
            });
            html += `<p><strong>Total de visitas:</strong> ${suma}</p>`;
            html += `<h5>Distribución por motivo:</h5><ul>`;

            report.data.forEach(item => {
                html += `<li>${item.visit_purpose}: ${item.count} visitas</li>`;
            });

            html += `</ul>`;
        } else if (params.reportType === 'detailed') {
           html += `<div style="max-height: 300px; overflow-y: auto;">
           <table style="width: 100%; border-collapse: collapse;">
               <thead>
                   <tr style="background-color: #f0f0f0;">
                       <th style="padding: 8px; border: 1px solid #ddd;">Código</th>
                       <th style="padding: 8px; border: 1px solid #ddd;">Nombre</th>
                       <th style="padding: 8px; border: 1px solid #ddd;">Empresa</th>
                       <th style="padding: 8px; border: 1px solid #ddd;">Motivo</th>
                       <th style="padding: 8px; border: 1px solid #ddd;">Local</th>
                       <th style="padding: 8px; border: 1px solid #ddd;">Entrada</th>
                       <th style="padding: 8px; border: 1px solid #ddd;">Salida</th>
                   </tr>
               </thead>
               <tbody>`;

            report.data.forEach(visitor => {
                html += `<tr>
               <td style="padding: 8px; border: 1px solid #ddd;">${visitor.visitor_code}</td>
               <td style="padding: 8px; border: 1px solid #ddd;">${visitor.full_name}</td>
               <td style="padding: 8px; border: 1px solid #ddd;">${visitor.company}</td>
               <td style="padding: 8px; border: 1px solid #ddd;">${visitor.visit_purpose}</td>
               <td style="padding: 8px; border: 1px solid #ddd;">${visitor.access_area_name || '-'}</td>
               <td style="padding: 8px; border: 1px solid #ddd;">${this.formatDateTime(visitor.check_in_time)}</td>
               <td style="padding: 8px; border: 1px solid #ddd;">${visitor.check_out_time ? this.formatDateTime(visitor.check_out_time) : 'N/A'}</td>
           </tr>`;
            });

            html += `</tbody></table></div>`;

        } else {
            html = `<pre>${JSON.stringify(report.data, null, 2)}</pre>`;
        }

        reportData.innerHTML = html;
    }

    generateSummaryReport(data) {
        console.log('Generando reporte de resumen:', data);

        if (!data || data.length === 0) {
            return `
                <div class="empty-state">
                    <i class="fas fa-chart-pie"></i>
                    <p>No hay datos para el período seleccionado</p>
                </div>
            `;
        }

        // Calcular estadísticas
        let totalVisits = 0;
        let activeVisits = 0;
        const purposeCount = {};
        const companyCount = {};
        const employeeCount = {};

        data.forEach(item => {
            totalVisits++;

            if (item.status === 'active') {
                activeVisits++;
            }

            // Contar por motivo
            const purpose = item.visit_purpose || 'Sin especificar';
            purposeCount[purpose] = (purposeCount[purpose] || 0) + 1;

            // Contar por empresa
            const company = item.company || 'Sin empresa';
            companyCount[company] = (companyCount[company] || 0) + 1;

            // Contar por empleado
            const employee = item.employee_name || 'Sin empleado';
            employeeCount[employee] = (employeeCount[employee] || 0) + 1;
        });

        const checkedOutVisits = totalVisits - activeVisits;
        const avgDuration = data.reduce((sum, item) => {
            if (item.check_out_time) {
                const checkIn = new Date(item.check_in_time);
                const checkOut = new Date(item.check_out_time);
                return sum + (checkOut - checkIn) / (1000 * 60); // minutos
            }
            return sum;
        }, 0) / checkedOutVisits || 0;

        // Ordenar propósitos por frecuencia
        const sortedPurposes = Object.entries(purposeCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10); // Top 10

        // Ordenar empresas por frecuencia
        const sortedCompanies = Object.entries(companyCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);

        // Ordenar empleados por frecuencia
        const sortedEmployees = Object.entries(employeeCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);

        let html = `
            <div class="report-summary">
                <div class="summary-stats">
                    <div class="stat-card">
                        <div class="stat-icon">
                            <i class="fas fa-users"></i>
                        </div>
                        <div class="stat-content">
                            <h3>${totalVisits}</h3>
                            <p>Total de visitas</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">
                            <i class="fas fa-user-check"></i>
                        </div>
                        <div class="stat-content">
                            <h3>${activeVisits}</h3>
                            <p>Visitas activas</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">
                            <i class="fas fa-door-closed"></i>
                        </div>
                        <div class="stat-content">
                            <h3>${checkedOutVisits}</h3>
                            <p>Visitas finalizadas</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">
                            <i class="fas fa-clock"></i>
                        </div>
                        <div class="stat-content">
                            <h3>${Math.round(avgDuration)}</h3>
                            <p>Minutos promedio</p>
                        </div>
                    </div>
                </div>
                
                <div class="summary-charts">
                    <div class="chart-section">
                        <h4><i class="fas fa-chart-pie"></i> Distribución por Motivo</h4>
                        <div class="chart-container-small">
                            <canvas id="purposeChart"></canvas>
                        </div>
                        <div class="chart-data">
                            <ul class="data-list">
        `;

        // Agregar lista de propósitos
        sortedPurposes.forEach(([purpose, count]) => {
            const percentage = ((count / totalVisits) * 100).toFixed(1);
            html += `
                <li>
                    <span class="data-label">${purpose}</span>
                    <span class="data-value">${count} (${percentage}%)</span>
                    <div class="data-bar" style="width: ${percentage}%"></div>
                </li>
            `;
        });

        html += `
                            </ul>
                        </div>
                    </div>
                    
                    <div class="chart-section">
                        <h4><i class="fas fa-building"></i> Empresas más Frecuentes</h4>
                        <div class="chart-container-small">
                            <canvas id="companyChart"></canvas>
                        </div>
                        <div class="chart-data">
                            <ul class="data-list">
        `;

        // Agregar lista de empresas
        sortedCompanies.forEach(([company, count]) => {
            const percentage = ((count / totalVisits) * 100).toFixed(1);
            html += `
                <li>
                    <span class="data-label">${company}</span>
                    <span class="data-value">${count} (${percentage}%)</span>
                    <div class="data-bar" style="width: ${percentage}%"></div>
                </li>
            `;
        });

        html += `
                            </ul>
                        </div>
                    </div>
                </div>
                
                <div class="summary-table">
                    <h4><i class="fas fa-user-tie"></i> Empleados más Visitados</h4>
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Empleado</th>
                                    <th>Departamento</th>
                                    <th>Visitas</th>
                                    <th>Porcentaje</th>
                                    <th>Última Visita</th>
                                </tr>
                            </thead>
                            <tbody>
        `;

        // Agregar tabla de empleados
        sortedEmployees.forEach(([employee, count]) => {
            const percentage = ((count / totalVisits) * 100).toFixed(1);
            const lastVisit = data.find(item => item.employee_name === employee)?.check_in_time;
            const lastVisitFormatted = lastVisit ? this.formatDateTime(lastVisit) : 'N/A';

            html += `
                <tr>
                    <td>${employee}</td>
                    <td>${data.find(item => item.employee_name === employee)?.department || 'N/A'}</td>
                    <td>${count}</td>
                    <td>
                        <div class="percentage-bar">
                            <div class="percentage-fill" style="width: ${percentage}%"></div>
                            <span class="percentage-text">${percentage}%</span>
                        </div>
                    </td>
                    <td>${lastVisitFormatted}</td>
                </tr>
            `;
        });

        html += `
                            </tbody>
                        </table>
                    </div>
                </div>
                
                <div class="summary-insights">
                    <h4><i class="fas fa-lightbulb"></i> Insights</h4>
                    <div class="insights-grid">
                        <div class="insight-card">
                            <i class="fas fa-bullseye"></i>
                            <h5>Motivo Principal</h5>
                            <p>${sortedPurposes[0]?.[0] || 'N/A'} (${sortedPurposes[0]?.[1] || 0} visitas)</p>
                        </div>
                        <div class="insight-card">
                            <i class="fas fa-star"></i>
                            <h5>Empresa Principal</h5>
                            <p>${sortedCompanies[0]?.[0] || 'N/A'} (${sortedCompanies[0]?.[1] || 0} visitas)</p>
                        </div>
                        <div class="insight-card">
                            <i class="fas fa-crown"></i>
                            <h5>Empleado Principal</h5>
                            <p>${sortedEmployees[0]?.[0] || 'N/A'} (${sortedEmployees[0]?.[1] || 0} visitas)</p>
                        </div>
                        <div class="insight-card">
                            <i class="fas fa-chart-line"></i>
                            <h5>Tasa de Finalización</h5>
                            <p>${((checkedOutVisits / totalVisits) * 100).toFixed(1)}%</p>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Crear gráficos después de que se inserte el HTML
        setTimeout(() => {
            this.createPurposeChart(sortedPurposes);
            this.createCompanyChart(sortedCompanies);
        }, 100);

        return html;
    }

    generateDetailedReport(data) {
        console.log('Generando reporte detallado:', data);

        if (!data || data.length === 0) {
            return `
                <div class="empty-state">
                    <i class="fas fa-list-alt"></i>
                    <p>No hay datos para el período seleccionado</p>
                </div>
            `;
        }

        let html = `
            <div class="detailed-report">
                <div class="report-header">
                    <div class="header-info">
                        <h4>Reporte Detallado de Visitantes</h4>
                        <p>Total de registros: ${data.length}</p>
                    </div>
                    <div class="header-actions">
                        <button onclick="app.exportReportToCSV()" class="btn btn-small">
                            <i class="fas fa-download"></i> Exportar CSV
                        </button>
                        <button onclick="window.print()" class="btn btn-small">
                            <i class="fas fa-print"></i> Imprimir
                        </button>
                    </div>
                </div>
                
                <div class="report-filters">
                    <div class="filter-group">
                        <label>Filtrar por estado:</label>
                        <select id="filterStatusDetailed" class="form-control form-control-sm" onchange="app.filterDetailedTable()">
                            <option value="all">Todos</option>
                            <option value="active">Activos</option>
                            <option value="checked-out">Finalizados</option>
                        </select>
                    </div>
                    <div class="filter-group">
                        <label>Filtrar por motivo:</label>
                        <select id="filterPurposeDetailed" class="form-control form-control-sm" onchange="app.filterDetailedTable()">
                            <option value="all">Todos</option>
        `;

        // Obtener propósitos únicos
        const purposes = [...new Set(data.map(item => item.visit_purpose))].sort();
        purposes.forEach(purpose => {
            html += `<option value="${purpose}">${purpose}</option>`;
        });

        html += `
                        </select>
                    </div>
                    <div class="filter-group">
                        <label>Buscar:</label>
                        <input type="text" id="searchDetailed" class="form-control form-control-sm" 
                               placeholder="Nombre, empresa, código..." onkeyup="app.filterDetailedTable()">
                    </div>
                </div>
                
                <div class="table-container">
                    <table id="detailedTable" class="data-table detailed-table">
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Nombre</th>
                                <th>Identificación</th>
                                <th>Empresa</th>
                                <th>Teléfono/Email</th>
                                <th>Motivo</th>
                                <th>Local</th>
                                <th>Empleado</th>
                                <th>Entrada</th>
                                <th>Salida</th>
                                <th>Duración</th>
                                <th>Estado</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
        `;

        // Agregar filas de datos
        data.forEach((item, index) => {
            const duration = item.check_out_time ?
                this.calculateDuration(item.check_in_time, item.check_out_time) : 'En curso';

            const statusClass = item.status === 'active' ? 'status-active' : 'status-checked-out';
            const statusText = item.status === 'active' ? 'ACTIVO' : 'FINALIZADA';

            html += `
                <tr data-status="${item.status}" data-purpose="${item.visit_purpose}" 
                    data-search="${item.full_name.toLowerCase()} ${item.company?.toLowerCase() || ''} ${item.visitor_code.toLowerCase()}">
                    <td><span class="badge-code">${item.visitor_code}</span></td>
                    <td><strong>${item.full_name}</strong></td>
                    <td>${item.identification_number}</td>
                    <td>${item.company || '-'}</td>
                    <td>
                        <small>
                            ${item.phone ? `<div><i class="fas fa-phone"></i> ${item.phone}</div>` : ''}
                            ${item.email ? `<div><i class="fas fa-envelope"></i> ${item.email}</div>` : ''}
                        </small>
                    </td>
                    <td><span class="badge badge-info">${item.visit_purpose}</span></td>
                    <td><strong>${item.access_area_name || '-'}</strong></td>
                    <td>
                        <div>${item.employee_name || '-'}</div>
                        <small class="text-muted">${item.department || ''}</small>
                    </td>
                    <td>${this.formatDateTime(item.check_in_time)}</td>
                    <td>${item.check_out_time ? this.formatDateTime(item.check_out_time) : '-'}</td>
                    <td>${duration}</td>
                    <td><span class="visitor-status ${statusClass}">${statusText}</span></td>
                    <td>
                        <div class="action-buttons">
                           
                            ${item.status === 'active' ? `
                            <button onclick="app.checkOutVisitor('${item.visitor_code}')" class="btn-action btn-danger" title="Registrar salida">
                                <i class="fas fa-door-open"></i>
                            </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        });

        html += `
                        </tbody>
                    </table>
                </div>
                
                <div class="report-footer">
                    <div class="footer-stats">
                        <span>Mostrando ${data.length} de ${data.length} registros</span>
                        <span id="filteredCount"></span>
                    </div>
                    <div class="footer-pagination">
                        <button id="prevPage" class="btn btn-sm" disabled>Anterior</button>
                        <span id="currentPage">1</span> de <span id="totalPages">1</span>
                        <button id="nextPage" class="btn btn-sm" disabled>Siguiente</button>
                    </div>
                </div>
                
                <div class="report-summary-cards">
                    <div class="summary-card">
                        <i class="fas fa-chart-bar"></i>
                        <div>
                            <h5>Resumen Rápido</h5>
                            <ul>
                                <li>Total visitas: ${data.length}</li>
                                <li>Activas: ${data.filter(d => d.status === 'active').length}</li>
                                <li>Finalizadas: ${data.filter(d => d.status === 'checked-out').length}</li>
                                <li>Duración promedio: ${this.calculateAverageDuration(data)} minutos</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
            
            <script>
                // Inicializar paginación
                app.initializePagination();
            </script>
        `;

        return html;
    }

    // Métodos auxiliares para los reportes
    createPurposeChart(purposeData) {
        try {
            const canvas = document.getElementById('purposeChart');
            if (!canvas) return;

            const ctx = canvas.getContext('2d');

            // Destruir gráfico anterior si existe
            if (window.purposeChart.destroy) {
                window.purposeChart.destroy();
            }

            const labels = purposeData.map(item => item[0]);
            const data = purposeData.map(item => item[1]);

            window.purposeChart = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: labels,
                    datasets: [{
                        data: data,
                        backgroundColor: [
                            '#2a5298', '#1e3c72', '#4a6fbb', '#6b8cd9',
                            '#8da8f7', '#afc4ff', '#d1e0ff', '#f0f5ff'
                        ],
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'right',
                            labels: {
                                font: {
                                    size: 10
                                }
                            }
                        }
                    }
                }
            });
        } catch (error) {
            console.error('Error creando gráfico de propósitos:', error);
        }
    }

    createCompanyChart(companyData) {
        try {
            const canvas = document.getElementById('companyChart');
            if (!canvas) return;

            const ctx = canvas.getContext('2d');

            // Destruir gráfico anterior si existe
            if (window.companyChart.destroy) {
                window.companyChart.destroy();
            }

            const labels = companyData.map(item => item[0]).slice(0, 8); // Top 8
            const data = companyData.map(item => item[1]).slice(0, 8);

            window.companyChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Visitas',
                        data: data,
                        backgroundColor: '#2a5298',
                        borderColor: '#1e3c72',
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                stepSize: 1
                            }
                        },
                        x: {
                            ticks: {
                                maxRotation: 45
                            }
                        }
                    },
                    plugins: {
                        legend: {
                            display: false
                        }
                    }
                }
            });
        } catch (error) {
            console.error('Error creando gráfico de empresas:', error);
        }
    }

    calculateDuration(start, end) {
        const startTime = new Date(start);
        const endTime = new Date(end);
        const diffMs = endTime - startTime;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const remainingMins = diffMins % 60;

        if (diffHours > 0) {
            return `${diffHours}h ${remainingMins}m`;
        } else {
            return `${remainingMins}m`;
        }
    }

    calculateAverageDuration(data) {
        const completedVisits = data.filter(item => item.check_out_time);
        if (completedVisits.length === 0) return 0;

        const totalDuration = completedVisits.reduce((sum, item) => {
            const start = new Date(item.check_in_time);
            const end = new Date(item.check_out_time);
            return sum + (end - start) / (1000 * 60); // minutos
        }, 0);

        return Math.round(totalDuration / completedVisits.length);
    }

    // Métodos para filtrado y paginación
    filterDetailedTable() {
        const statusFilter = document.getElementById('filterStatusDetailed').value;
        const purposeFilter = document.getElementById('filterPurposeDetailed').value;
        const searchFilter = document.getElementById('searchDetailed').value.toLowerCase();

        const rows = document.querySelectorAll('#detailedTable tbody tr');
        let visibleCount = 0;

        rows.forEach(row => {
            const status = row.getAttribute('data-status');
            const purpose = row.getAttribute('data-purpose');
            const searchText = row.getAttribute('data-search');

            const statusMatch = statusFilter === 'all' || status === statusFilter;
            const purposeMatch = purposeFilter === 'all' || purpose === purposeFilter;
            const searchMatch = !searchFilter || searchText.includes(searchFilter);

            if (statusMatch && purposeMatch && searchMatch) {
                row.style.display = '';
                visibleCount++;
            } else {
                row.style.display = 'none';
            }
        });

        // Actualizar contador
        const filteredCount = document.getElementById('filteredCount');
        if (filteredCount) {
            if (visibleCount !== rows.length) {
                filteredCount.textContent = ` (Filtrados: ${visibleCount})`;
            } else {
                filteredCount.textContent = '';
            }
        }
    }

    initializePagination() {
        const rowsPerPage = 20;
        const rows = document.querySelectorAll('#detailedTable tbody tr:not([style*="display: none"])');
        const totalPages = Math.ceil(rows.length / rowsPerPage);

        document.getElementById('totalPages').textContent = totalPages;

        this.showPage(1, rows, rowsPerPage);

        // Configurar botones
        document.getElementById('prevPage').onclick = () => {
            const current = parseInt(document.getElementById('currentPage').textContent);
            if (current > 1) this.showPage(current - 1, rows, rowsPerPage);
        };

        document.getElementById('nextPage').onclick = () => {
            const current = parseInt(document.getElementById('currentPage').textContent);
            if (current < totalPages) this.showPage(current + 1, rows, rowsPerPage);
        };
    }

    showPage(page, rows, rowsPerPage) {
        const start = (page - 1) * rowsPerPage;
        const end = start + rowsPerPage;

        rows.forEach((row, index) => {
            if (index >= start && index < end) {
                row.style.display = '';
            } else {
                row.style.display = 'none';
            }
        });

        document.getElementById('currentPage').textContent = page;
        document.getElementById('prevPage').disabled = page <= 1;
        document.getElementById('nextPage').disabled = page >= Math.ceil(rows.length / rowsPerPage);
    }

    exportReportToCSV() {
        const table = document.getElementById('detailedTable');
        if (!table) {
            this.showNotification('No hay datos para exportar', 'warning');
            return;
        }

        let csv = [];
        const rows = table.querySelectorAll('tr');

        // Encabezados
        const headers = [];
        table.querySelectorAll('th').forEach(th => {
            headers.push(th.textContent.replace(/\n/g, ' ').trim());
        });
        csv.push(headers.join(','));

        // Datos
        rows.forEach(row => {
            if (row.style.display !== 'none') {
                const rowData = [];
                row.querySelectorAll('td').forEach((td, index) => {
                    // Excluir columna de acciones
                    if (index !== headers.length - 1) {
                        let text = td.textContent.replace(/\n/g, ' ').trim();
                        // Escapar comas
                        if (text.includes(',')) {
                            text = `"${text}"`;
                        }
                        rowData.push(text);
                    }
                });
                csv.push(rowData.join(','));
            }
        });

        // Descargar archivo
        const csvContent = csv.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');

        if (navigator.msSaveBlob) {
            navigator.msSaveBlob(blob, 'reporte_visitantes.csv');
        } else {
            link.href = URL.createObjectURL(blob);
            link.download = 'reporte_visitantes_' + new Date().toISOString().slice(0, 10) + '.csv';
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        this.showNotification('Reporte exportado exitosamente', 'success');
    }

    /* viewVisitorDetails(visitorId) {
         // Implementar vista modal de detalles
         this.showNotification(`Cargando detalles del visitante ${visitorId}...`, 'info');
         
         // Aquí puedes implementar una llamada a la API para obtener detalles completos
         // y mostrarlos en un modal
         console.log('Ver detalles del visitante:', visitorId);
     }*/



    async saveSettings() {
        const settings = {
            companyName: document.getElementById('companyName').value,
            autoCheckout: document.getElementById('autoCheckout').value,
            maxVisitors: document.getElementById('maxVisitors').value,
            // enableEmailNotifications: document.getElementById('enableEmailNotifications').checked,
            // Agregar más configuraciones aquí
        };

        try {
            const result = await this.api.saveSettings(settings);
            if (result.success) {
                this.showNotification('Configuración guardada exitosamente', 'success');
            } else {
                this.showNotification('Error al guardar configuración', 'error');
            }
        } catch (error) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    exportData(format) {
        this.showNotification(`Exportando datos en formato ${format.toUpperCase()}...`, 'info');
        // Aquí iría la lógica de exportación real
    }

    printBadge() {
        window.print();
    }

    // Actualización de UI
    updateDashboardStats(stats) {
        if (stats) {
            const totalVisitors = document.getElementById('totalVisitors');
            const activeVisitors = document.getElementById('activeVisitors');
            const totalEmployees = document.getElementById('totalEmployees');
            const avgVisitTime = document.getElementById('avgVisitTime');

            if (totalVisitors) totalVisitors.textContent = stats.total_visitors || 0;
            if (activeVisitors) activeVisitors.textContent = stats.active_visitors || 0;
            if (totalEmployees) totalEmployees.textContent = AppState.employees.length || 0;
            if (avgVisitTime) avgVisitTime.textContent = Math.round(stats.avg_visit_time) || 0;

            // Actualizar estadísticas rápidas
            const quickToday = document.getElementById('quickToday');
            const quickOccupancy = document.getElementById('quickOccupancy');
            const quickAvgTime = document.getElementById('quickAvgTime');

            if (quickToday) quickToday.textContent = stats.total_visitors || 0;
            if (quickOccupancy) quickOccupancy.textContent = `${Math.round((stats.active_visitors || 0) / 10 * 100)}%`;
            if (quickAvgTime) quickAvgTime.textContent = `${Math.round(stats.avg_visit_time) || 0}m`;
        }
    }

    updateRecentActivity(visitors) {
        const container = document.getElementById('recentActivity');

        if (!container) return;

        const list = Array.isArray(visitors) ? visitors : (visitors && visitors.data ? visitors.data : []);

        if (!list || list.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-users"></i>
                    <p>No hay actividad reciente</p>
                </div>
            `;
            return;
        }

        const html = list.slice(0, 8).map(visitor => `
            <div class="visitor-item">
                <div class="visitor-info">
                    <h4>${visitor.full_name} 
                        <span class="badge badge-primary">${visitor.visitor_code}</span>
                    </h4>
                    <p>${visitor.company || 'Sin empresa'} | ${visitor.visit_purpose}</p>
                    <p><small>${this.formatDateTime(visitor.check_in_time)}</small></p>
                </div>
                <div class="visitor-status ${visitor.status === 'active' ? 'status-active' : 'status-checked-out'}">
                    ${visitor.status === 'active' ? 'ACTIVO' : 'FINALIZADA'}
                </div>
            </div>
        `).join('');

        container.innerHTML = html;
    }

    updateCurrentVisitorsList(visitors) {
        const container = document.getElementById('currentVisitors');

        if (!container) return;

        if (!visitors || visitors.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-users"></i>
                    <p>No hay visitantes en las instalaciones</p>
                </div>
            `;
            return;
        }

        const html = visitors.map(visitor => `
            <div class="visitor-item">
                <div class="visitor-info">
                    <h4>${visitor.full_name} 
                        <span class="badge badge-primary">${visitor.visitor_code}</span>
                    </h4>
                    <p>${visitor.company || 'Sin empresa'} | Visita a: ${visitor.employee_name || 'N/A'}</p>
                    <p><small>Entrada: ${this.formatDateTime(visitor.check_in_time)}</small></p>
                </div>
                <div class="visitor-actions">
                    <button class="btn btn-small btn-success" onclick="app.checkOutVisitor('${visitor.visitor_code}')">
                        <i class="fas fa-door-open"></i> Salida
                    </button>
                </div>
            </div>
        `).join('');

        container.innerHTML = html;
    }

    updateBadgePreview() {
        const name = document.getElementById('visitorName');
        const company = document.getElementById('visitorCompany');
        const employeeSelect = document.getElementById('employeeToVisit');
        const purpose = document.getElementById('visitPurpose');
        const previewName = document.getElementById('previewName');
        const previewCompany = document.getElementById('previewCompany');
        const previewEmployee = document.getElementById('previewEmployee');
        const previewPurpose = document.getElementById('previewPurpose');
        const previewTime = document.getElementById('previewTime');

        if (!name || !previewName) return;

        let employeeName = '[Empleado]';
        if (employeeSelect && employeeSelect.value) {
            const employee = AppState.employees.find(e => e.id == employeeSelect.value);
            if (employee) {
                employeeName = employee.name;
            }
        }

        previewName.textContent = name.value || '[Nombre]';
        previewCompany.textContent = company ? company.value || '[Empresa]' : '[Empresa]';
        previewEmployee.textContent = employeeName;
        previewPurpose.textContent = purpose ? purpose.value || '[Motivo]' : '[Motivo]';
        previewTime.textContent = this.formatTime(new Date());

        // Habilitar/deshabilitar botón de impresión
        const printBadgeBtn = document.getElementById('printBadge');
        if (printBadgeBtn) {
            const requiredFields = ['visitorName', 'visitorId', 'visitPurpose', 'employeeToVisit'];
            const isComplete = requiredFields.every(id => {
                const element = document.getElementById(id);
                return element && element.value.trim() !== '';
            });

            printBadgeBtn.disabled = !isComplete;
        }
    }

    updateBadgePreviewWithData(visitorData) {
        /* const previewName = document.getElementById('previewName');
         const previewCompany = document.getElementById('previewCompany');
         const previewEmployee = document.getElementById('previewEmployee');
         const previewPurpose = document.getElementById('previewPurpose');
         const previewTime = document.getElementById('previewTime');
         const previewCode = document.getElementById('previewCode');
         
         if (!previewName) return;
         
         previewName.textContent = visitorData.full_name;
         previewCompany.textContent = visitorData.company || '';
         previewEmployee.textContent = visitorData.employee_name || '';
         previewPurpose.textContent = visitorData.visit_purpose;
         previewTime.textContent = this.formatDateTime(visitorData.check_in_time);
         if (previewCode) previewCode.textContent = visitorData.visitor_code;
         
         // Generar código de barras
         if (typeof JsBarcode !== 'undefined') {
             const barcodeElement = document.getElementById('barcode');
             if (barcodeElement) {
                 JsBarcode(barcodeElement, visitorData.visitor_code, {
                     format: "CODE128",
                     width: 2,
                     height: 40,
                     displayValue: false
                 });
             }
         }
         
         const printBadgeBtn = document.getElementById('printBadge');
         if (printBadgeBtn) printBadgeBtn.disabled = false;*/
    }

    updateSettingsForm(settings) {
        // Actualizar formulario de configuración con los valores del servidor
        Object.keys(settings).forEach(key => {
            const element = document.getElementById(key);
            if (element) {
                if (element.type === 'checkbox') {
                    element.checked = settings[key].value === 'true' || settings[key].value === true;
                } else {
                    element.value = settings[key].value;
                }
            }
        });
    }

    updateFooterStats(stats) {
        const footerVisitors = document.getElementById('footerVisitors');
        const footerStats = document.getElementById('footerStats');

        if (footerVisitors) footerVisitors.textContent = stats?.total_visitors || 0;
        if (footerStats) footerStats.style.display = 'block';
    }

    updateCurrentTime() {
        const now = new Date();
        const timeString = now.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit'
        });
        const dateString = now.toLocaleDateString('es-ES', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });

        const currentTimeElement = document.getElementById('currentTime');
        if (currentTimeElement) {
            currentTimeElement.textContent = `${timeString} | ${dateString}`;
        }
    }

    // Utilidades
    formatDateTime(dateTime) {
        if (!dateTime) return 'N/A';
        const date = new Date(dateTime);
        return date.toLocaleString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    }

    formatTime(date) {
        return date.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        if (!notification) return;

        notification.textContent = message;
        notification.className = `notification notification-${type}`;

        // Mostrar notificación
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);

        // Ocultar notificación después de 5 segundos
        setTimeout(() => {
            notification.classList.remove('show');
        }, 5000);
    }

    startAutoRefresh() {
        // Actualizar dashboard cada 30 segundos
        setInterval(() => {
            if (AppState.currentView === 'dashboard') {
                this.loadDashboardData();
            }
        }, 30000);

        // Verificar estado del servidor cada minuto
        setInterval(() => {
            this.checkServerStatus();
        }, 60000);
    }

    async checkServerStatus() {
        try {
            await this.api.getVisitorStats();
            const serverStatus = document.getElementById('serverStatus');
            const systemStatus = document.getElementById('systemStatus');

            if (serverStatus) serverStatus.textContent = 'Servidor: OK';
            if (systemStatus) systemStatus.className = 'system-status status-online';
        } catch (error) {
            const serverStatus = document.getElementById('serverStatus');
            const systemStatus = document.getElementById('systemStatus');

            if (serverStatus) serverStatus.textContent = 'Servidor: ERROR';
            if (systemStatus) systemStatus.className = 'system-status status-offline';
        }
    }

    // Funciones auxiliares para uso global
    checkOutVisitor(code) {
        const exitCodeInput = document.getElementById('exitVisitorCode');
        if (exitCodeInput) {
            exitCodeInput.value = code;
            this.validateExitCode(code);
            this.switchView('listado');
        }
    }

    showQuickCheckinModal() {
        // Cargar empleados en el modal
        const select = document.getElementById('quickEmployee');
        if (!select) return;

        select.innerHTML = '<option value="">Seleccionar empleado</option>';

        AppState.employees.forEach(employee => {
            const option = document.createElement('option');
            option.value = employee.id;
            option.textContent = `${employee.name} - ${employee.department}`;
            select.appendChild(option);
        });

        const modal = document.getElementById('quickCheckinModal');
        if (modal) modal.classList.add('active');
    }

    async processQuickCheckin() {
        const name = document.getElementById('quickName');
        const company = document.getElementById('quickCompany');
        const employeeSelect = document.getElementById('quickEmployee');

        if (!name || !employeeSelect) return;

        if (!name.value || !employeeSelect.value) {
            this.showNotification('Por favor complete los campos requeridos', 'warning');
            return;
        }

        try {
            const result = await this.api.registerVisitor({
                full_name: name.value,
                identification_number: 'QUICK-' + Date.now(),
                company: company ? company.value : '',
                visit_purpose: 'Visita rápida',
                employee_to_visit: parseInt(employeeSelect.value),
                notes: 'Check-in rápido'
            });

            if (result.success) {
                this.showNotification(`Check-in rápido exitoso: ${result.data.visitor_code}`, 'success');
                const modal = document.getElementById('quickCheckinModal');
                if (modal) modal.classList.remove('active');

                // Limpiar campos
                name.value = '';
                if (company) company.value = '';
                employeeSelect.value = '';

                // Actualizar datos
                await this.loadDashboardData();
                await this.loadCurrentVisitors();

            } else {
                this.showNotification('Error en check-in rápido', 'error');
            }
        } catch (error) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    // Gráfico
    /* updateChart() {
         try {
             // Obtener el elemento canvas
             const canvas = document.getElementById('visitChart');
             if (!canvas) {
                 console.warn('Canvas #visitChart no encontrado');
                 return;
             }
             
             // Verificar si hay un gráfico anterior
             if (window.visitChartInstance && typeof window.visitChartInstance.destroy === 'function') {
                 try {
                     window.visitChartInstance.destroy();
                 } catch (e) {
                     console.warn('Error al destruir gráfico anterior:', e);
                 }
                 window.visitChartInstance = null;
             }
             
             // Limpiar canvas
             const ctx = canvas.getContext('2d');
             ctx.clearRect(0, 0, canvas.width, canvas.height);
             
             // Verificar que Chart esté disponible
             if (typeof Chart === 'undefined') {
                 this.showTextOnCanvas(canvas, 'Chart.js no disponible');
                 return;
             }
             
             // Datos del gráfico
             const data = {
                 labels: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
                 datasets: [{
                     label: 'Visitantes',
                     data: [12, 19, 8, 15, 12, 5, 2],
                     backgroundColor: '#2a5298',
                     borderColor: '#1e3c72',
                     borderWidth: 1
                 }]
             };
             
             // Crear nuevo gráfico
             window.visitChartInstance = new Chart(ctx, {
                 type: 'bar',
                 data: data,
                 options: {
                     responsive: true,
                     maintainAspectRatio: false
                 }
             });
             
         } catch (error) {
             console.error('Error en updateChart:', error);
             const canvas = document.getElementById('visitChart');
             if (canvas) {
                 this.showTextOnCanvas(canvas, 'Error en gráfico');
             }
         }
     }*/

    // Método auxiliar
    /*  showTextOnCanvas(canvas, text) {
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#f8f9fa';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#666';
          ctx.font = '14px Arial';
          ctx.textAlign = 'center';
          ctx.fillText(text, canvas.width / 2, canvas.height / 2);
      }*/

    // Cargar locales para el formulario de registro
    async loadAccessAreasForForm() {
        try {
            const res = await this.api.getAccessAreas();
            const select = document.getElementById('accessAreaId');
            if (!select) return;

            select.innerHTML = '<option value="">Seleccione el local...</option>';
            if (res && res.success && res.data) {
                res.data.forEach(area => {
                    const opt = document.createElement('option');
                    opt.value = area.id;
                    opt.textContent = area.name;
                    select.appendChild(opt);
                });
            }
        } catch (e) {
            console.error('Error al cargar locales de acceso para formulario:', e);
        }
    }

    // Manejar entrada en el CI (entrada manual o escáner SUNMI)
    handleCIInput(value) {
        const cleanValue = value.trim();

        if (/^[aA]/.test(cleanValue) || cleanValue.toUpperCase().includes('CI:')) {
            // Es un escaneo de código de barras.
            // Para evitar procesar a mitad del escaneo, usamos un temporizador.
            if (this.scanTimeout) {
                clearTimeout(this.scanTimeout);
            }

            this.scanTimeout = setTimeout(() => {
                this.processScannedData(cleanValue);
            }, 150);

            return;
        }

        // Entrada manual (solo números)
        const badge = document.getElementById('ciScannerBadge');
        if (badge) badge.classList.add('hidden');

        if (cleanValue.length === 11 && /^\d+$/.test(cleanValue)) {
            this.checkControlList(cleanValue);
            this.buscarVisitante();
        } else {
            // Ocultar alerta de lista de control si el CI está incompleto o inválido
            document.getElementById('controlListAlert')?.classList.add('hidden');
        }
    }

    // Procesar datos escaneados del carnet de identidad
    processScannedData(value) {
        const cleanValue = value.trim();
        console.log("Procesando datos escaneados:", cleanValue);

        let ci = '';
        let fullName = '';

        // Formato 1: Multilínea (N:nombre, A:apellidos, CI:carnet, FV:vencimiento)
        if (cleanValue.toUpperCase().includes('CI:')) {
            const lines = cleanValue.split(/[\r\n]+/);
            let name = '';
            let surnames = '';

            lines.forEach(line => {
                const cleanLine = line.trim();
                const upper = cleanLine.toUpperCase();

                if (upper.startsWith('CI:')) {
                    ci = cleanLine.substring(3).trim();
                } else if (upper.startsWith('N:')) {
                    name = cleanLine.substring(2).trim();
                } else if (upper.startsWith('A:')) {
                    surnames = cleanLine.substring(2).trim();
                }
            });

            if (ci) {
                fullName = `${name} ${surnames}`.replace(/\s+/g, ' ').trim();
            }
        }
        // Formato 2: Delimitado clásico (a[CI][separador][apellidos][nombres]...)
        else if (cleanValue.length > 12 && /^[aA]\d{11}/.test(cleanValue)) {
            // El separador es el carácter inmediatamente posterior a los 11 dígitos del CI (índice 12)
            const separator = cleanValue.charAt(12);
            // Dividir el resto del string usando ese separador
            const parts = cleanValue.substring(1).split(separator);

            if (parts.length >= 4) {
                ci = parts[0];
                const apellido1 = parts[1] || '';
                const apellido2 = parts[2] || '';
                const nombres = parts[3] || '';
                fullName = `${nombres} ${apellido1} ${apellido2}`.replace(/\s+/g, ' ').trim();
            }
        }

        if (ci) {
            // Rellenar campos en formulario
            const visitorIdField = document.getElementById('visitorId');
            const visitorNameField = document.getElementById('visitorName');

            if (visitorIdField && visitorNameField) {
                visitorIdField.value = ci;
                visitorNameField.value = fullName;

                // Mostrar distintivo de escaneo activo
                const badge = document.getElementById('ciScannerBadge');
                if (badge) badge.classList.remove('hidden');

                // Consultar lista de control (Whitelist/Blacklist)
                this.checkControlList(ci);

                // Intentar buscar foto/detalles en FUC/MINJUS
                this.buscarVisitante();
            }
        } else {
            console.warn("Los datos escaneados no coinciden con formatos conocidos de carnet:", cleanValue);
        }
    }

    // Verificar si un CI está en lista negra o blanca
    async checkControlList(ci) {
        try {
            const res = await this.api.checkControlList(ci);
            const alertDiv = document.getElementById('controlListAlert');
            const alertContent = document.getElementById('controlListAlertContent');

            if (!alertDiv || !alertContent) return;

            if (res && res.success && res.listed) {
                alertDiv.classList.remove('hidden', 'alert-black', 'alert-white');
                
                if (res.list_type === 'black') {
                    alertDiv.classList.add('alert-black');
                    alertContent.innerHTML = `
                        <div class="alert-icon"><i class="fas fa-ban"></i></div>
                        <div>
                            <strong>ATENCIÓN: Persona en Lista Negra (Acceso Restringido)</strong>
                            <div class="alert-reason">Motivo: ${res.reason}</div>
                        </div>
                    `;
                    this.showNotification('¡Advertencia! Visitante en LISTA NEGRA.', 'warning');
                } else if (res.list_type === 'white') {
                    alertDiv.classList.add('alert-white');
                    alertContent.innerHTML = `
                        <div class="alert-icon"><i class="fas fa-star"></i></div>
                        <div>
                            <strong>Personal Autorizado / Directivo (Lista Blanca)</strong>
                            <div class="alert-reason">Observaciones: ${res.reason}</div>
                        </div>
                    `;
                    this.showNotification('Persona autorizada (Lista Blanca).', 'info');
                }
            } else {
                alertDiv.classList.add('hidden');
            }
        } catch (e) {
            console.error('Error al consultar lista de control:', e);
        }
    }

    // ===== GESTIÓN DE USUARIOS =====
    async loadUsers() {
        if (this.usersPager) {
            await this.usersPager.load();
        }
    }

    async openUserModal(userId = null) {
        const modal = document.getElementById('userModal');
        if (!modal) return;

        document.getElementById('userModalId').value = userId || '';
        document.getElementById('userModalUsername').value = '';
        document.getElementById('userModalFullName').value = '';
        document.getElementById('userModalEmail').value = '';
        document.getElementById('userModalRole').value = 'receptionist';
        document.getElementById('userModalPassword').value = '';

        const title = document.getElementById('userModalTitle');
        const hint = document.getElementById('passwordHint');

        if (userId) {
            title.innerHTML = '<i class="fas fa-edit"></i> Editar Usuario';
            hint.style.display = 'inline';
            try {
                // Obtener datos del usuario específico filtrando desde local o api
                const usersRes = await this.api.getUsers();
                const u = usersRes.data.find(x => x.id == userId);
                if (u) {
                    document.getElementById('userModalUsername').value = u.username;
                    document.getElementById('userModalFullName').value = u.full_name;
                    document.getElementById('userModalEmail').value = u.email || '';
                    document.getElementById('userModalRole').value = u.role;
                }
            } catch (e) {
                this.showNotification('Error obteniendo detalles del usuario', 'error');
            }
        } else {
            title.innerHTML = '<i class="fas fa-user-plus"></i> Nuevo Usuario';
            hint.style.display = 'none';
        }

        modal.classList.add('active');
    }

    async saveUser() {
        const id = document.getElementById('userModalId').value;
        const username = document.getElementById('userModalUsername').value.trim();
        const fullName = document.getElementById('userModalFullName').value.trim();
        const email = document.getElementById('userModalEmail').value.trim();
        const role = document.getElementById('userModalRole').value;
        const password = document.getElementById('userModalPassword').value;

        if (!username || !fullName) {
            this.showNotification('Por favor, complete los campos obligatorios.', 'warning');
            return;
        }

        try {
            let res;
            if (id) {
                res = await this.api.updateUser({ user_id: id, username, full_name: fullName, email, role, password });
            } else {
                if (!password) {
                    this.showNotification('La contraseña es requerida para nuevos usuarios.', 'warning');
                    return;
                }
                res = await this.api.createUser({ username, password, full_name: fullName, email, role });
            }

            if (res && res.success) {
                this.showNotification(res.message || 'Usuario guardado exitosamente.', 'success');
                document.getElementById('userModal').classList.remove('active');
                this.loadUsers();
            } else {
                this.showNotification(res.message || 'Error al guardar usuario.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    async deleteUser(userId) {
        if (!confirm('¿Está seguro de que desea eliminar este usuario?')) return;
        try {
            const res = await this.api.deleteUser(userId);
            if (res && res.success) {
                this.showNotification(res.message || 'Usuario eliminado.', 'success');
                this.loadUsers();
            } else {
                this.showNotification(res.message || 'Error al eliminar usuario.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    // ===== GESTIÓN DE EMPLEADOS =====
    async loadEmployeesAdmin() {
        if (this.employeesPager) {
            await this.employeesPager.load();
        }
    }

    async openEmployeeModal(id = null) {
        const modal = document.getElementById('employeeModal');
        if (!modal) return;

        document.getElementById('employeeModalId').value = id || '';
        document.getElementById('employeeModalName').value = '';
        document.getElementById('employeeModalDept').value = '';
        document.getElementById('employeeModalEmail').value = '';

        const title = document.getElementById('employeeModalTitle');

        if (id) {
            title.innerHTML = '<i class="fas fa-edit"></i> Editar Empleado';
            try {
                const res = await this.api.getAllEmployees();
                const emp = res.data.find(x => x.id == id);
                if (emp) {
                    document.getElementById('employeeModalName').value = emp.name;
                    document.getElementById('employeeModalDept').value = emp.department || '';
                    document.getElementById('employeeModalEmail').value = emp.email || '';
                }
            } catch (e) {
                this.showNotification('Error al cargar datos del empleado', 'error');
            }
        } else {
            title.innerHTML = '<i class="fas fa-plus"></i> Nuevo Empleado';
        }

        modal.classList.add('active');
    }

    async saveEmployee() {
        const id = document.getElementById('employeeModalId').value;
        const name = document.getElementById('employeeModalName').value.trim();
        const department = document.getElementById('employeeModalDept').value.trim();
        const email = document.getElementById('employeeModalEmail').value.trim();

        if (!name) {
            this.showNotification('El nombre completo es obligatorio.', 'warning');
            return;
        }

        try {
            let res;
            if (id) {
                res = await this.api.updateEmployee({ id, name, department, email });
            } else {
                res = await this.api.createEmployee({ name, department, email });
            }

            if (res && res.success) {
                this.showNotification(res.message || 'Empleado guardado.', 'success');
                document.getElementById('employeeModal').classList.remove('active');
                this.loadEmployeesAdmin();
                this.loadEmployeesForForm(); // Actualizar listado en formulario de registro
            } else {
                this.showNotification(res.message || 'Error al guardar empleado.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    async deleteEmployee(id) {
        if (!confirm('¿Está seguro de que desea eliminar este empleado?')) return;
        try {
            const res = await this.api.deleteEmployee(id);
            if (res && res.success) {
                this.showNotification(res.message || 'Empleado eliminado.', 'success');
                this.loadEmployeesAdmin();
                this.loadEmployeesForForm();
            } else {
                this.showNotification(res.message || 'Error al eliminar empleado.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    // ===== GESTIÓN DE LOCALES =====
    async loadAccessAreasAdmin() {
        if (this.accessAreasPager) {
            await this.accessAreasPager.load();
        }
    }

    async openAccessAreaModal(id = null) {
        const modal = document.getElementById('accessAreaModal');
        if (!modal) return;

        document.getElementById('accessAreaModalId').value = id || '';
        document.getElementById('accessAreaModalName').value = '';
        document.getElementById('accessAreaModalType').value = 'Oficina';
        document.getElementById('accessAreaModalDesc').value = '';

        const title = document.getElementById('accessAreaModalTitle');

        if (id) {
            title.innerHTML = '<i class="fas fa-edit"></i> Editar Local de Acceso';
            try {
                const res = await this.api.getAccessAreas();
                const area = res.data.find(x => x.id == id);
                if (area) {
                    document.getElementById('accessAreaModalName').value = area.name;
                    document.getElementById('accessAreaModalType').value = area.type || 'Oficina';
                    document.getElementById('accessAreaModalDesc').value = area.description || '';
                }
            } catch (e) {
                this.showNotification('Error al cargar datos del local', 'error');
            }
        } else {
            title.innerHTML = '<i class="fas fa-plus"></i> Nuevo Local de Acceso';
        }

        modal.classList.add('active');
    }

    async saveAccessArea() {
        const id = document.getElementById('accessAreaModalId').value;
        const name = document.getElementById('accessAreaModalName').value.trim();
        const type = document.getElementById('accessAreaModalType').value;
        const description = document.getElementById('accessAreaModalDesc').value.trim();

        if (!name) {
            this.showNotification('El nombre del local es obligatorio.', 'warning');
            return;
        }

        try {
            let res;
            if (id) {
                res = await this.api.updateAccessArea({ id, name, type, description });
            } else {
                res = await this.api.createAccessArea({ name, type, description });
            }

            if (res && res.success) {
                this.showNotification(res.message || 'Local guardado.', 'success');
                document.getElementById('accessAreaModal').classList.remove('active');
                this.loadAccessAreasAdmin();
                this.loadAccessAreasForForm(); // Actualizar listado en formulario de registro
            } else {
                this.showNotification(res.message || 'Error al guardar local.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    async deleteAccessArea(id) {
        if (!confirm('¿Está seguro de que desea eliminar este local de acceso?')) return;
        try {
            const res = await this.api.deleteAccessArea(id);
            if (res && res.success) {
                this.showNotification(res.message || 'Local de acceso eliminado.', 'success');
                this.loadAccessAreasAdmin();
                this.loadAccessAreasForForm();
            } else {
                this.showNotification(res.message || 'Error al eliminar local.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    // ===== GESTIÓN DE LISTAS DE CONTROL =====
    async loadControlList() {
        if (this.controlListPager) {
            await this.controlListPager.load();
        }
    }

    async openControlListModal(id = null) {
        const modal = document.getElementById('controlListModal');
        if (!modal) return;

        document.getElementById('controlListModalId').value = id || '';
        document.getElementById('controlListModalCI').value = '';
        document.getElementById('controlListModalType').value = 'black';
        document.getElementById('controlListModalReason').value = '';

        const title = document.getElementById('controlListModalTitle');

        if (id) {
            title.innerHTML = '<i class="fas fa-edit"></i> Editar Registro de Control';
            try {
                const res = await this.api.getControlLists();
                const item = res.data.find(x => x.id == id);
                if (item) {
                    document.getElementById('controlListModalCI').value = item.identification_number;
                    document.getElementById('controlListModalType').value = item.list_type;
                    document.getElementById('controlListModalReason').value = item.reason;
                }
            } catch (e) {
                this.showNotification('Error al cargar datos del registro', 'error');
            }
        } else {
            title.innerHTML = '<i class="fas fa-plus"></i> Agregar a Lista de Control';
        }

        modal.classList.add('active');
    }

    async saveControlListEntry() {
        const id = document.getElementById('controlListModalId').value;
        const identification_number = document.getElementById('controlListModalCI').value.trim();
        const list_type = document.getElementById('controlListModalType').value;
        const reason = document.getElementById('controlListModalReason').value.trim();

        if (!identification_number || !reason) {
            this.showNotification('La identificación y el motivo son obligatorios.', 'warning');
            return;
        }

        try {
            let res;
            if (id) {
                res = await this.api.updateControlListEntry({ id, identification_number, list_type, reason });
            } else {
                res = await this.api.createControlListEntry({ identification_number, list_type, reason });
            }

            if (res && res.success) {
                this.showNotification(res.message || 'Registro guardado.', 'success');
                document.getElementById('controlListModal').classList.remove('active');
                this.loadControlList();
            } else {
                this.showNotification(res.message || 'Error al guardar en la lista de control.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    async deleteControlListEntry(id) {
        if (!confirm('¿Está seguro de que desea eliminar este registro de la lista de control?')) return;
        try {
            const res = await this.api.deleteControlListEntry(id);
            if (res && res.success) {
                this.showNotification(res.message || 'Registro eliminado.', 'success');
                this.loadControlList();
            } else {
                this.showNotification(res.message || 'Error al eliminar de la lista.', 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    // ===== EXPORTACIÓN (EXCEL / PDF) =====

    // Exportar listado de evacuación (visitantes actuales)
    async exportEvacuation(format) {
        try {
            const res = await this.api.getActiveVisitors();
            const activeList = Array.isArray(res) ? res : (res && res.data ? res.data : null);
            
            if (activeList && activeList.length > 0) {
                const headers = ['Código', 'Nombre Completo', 'Identificación', 'Empresa', 'Local de Acceso', 'Entrada'];
                const rows = activeList.map(v => [
                    v.visitor_code,
                    v.full_name,
                    v.identification_number,
                    v.company || '-',
                    v.access_area_name || '-',
                    this.formatDateTime(v.check_in_time)
                ]);

                if (format === 'excel') {
                    this.exportToCSV(headers, rows, 'listado_evacuacion_visitantes.csv');
                    this.showNotification('Excel de evacuación descargado.', 'success');
                } else if (format === 'pdf') {
                    this.exportToPDF('Plan de Evacuación - Personas Actualmente en Instalaciones', headers, rows);
                }
            } else {
                this.showNotification('No hay visitantes activos en este momento.', 'warning');
            }
        } catch (e) {
            this.showNotification('Error al exportar evacuación: ' + e.message, 'error');
        }
    }

    // Exportar el reporte actualmente en pantalla
    exportCurrentReport(format) {
        if (!this.currentReport || this.currentReport.length === 0) {
            this.showNotification('No hay datos en el reporte para exportar.', 'warning');
            return;
        }

        const title = `Reporte de Visitas (${this.currentReportType === 'summary' ? 'Resumen' : 'Detallado'})`;

        if (this.currentReportType === 'summary') {
            const headers = ['Motivo de la Visita', 'Total Visitas'];
            const rows = this.currentReport.map(item => [item.visit_purpose, item.count]);
            
            if (format === 'excel') {
                this.exportToCSV(headers, rows, 'reporte_resumen_visitas.csv');
            } else {
                this.exportToPDF(title, headers, rows);
            }
        } else if (this.currentReportType === 'detailed') {
            const headers = ['Código', 'Nombre Completo', 'Empresa', 'Motivo', 'Local', 'Entrada', 'Salida'];
            const rows = this.currentReport.map(v => [
                v.visitor_code,
                v.full_name,
                v.company || '-',
                v.visit_purpose,
                v.access_area_name || '-',
                this.formatDateTime(v.check_in_time),
                v.check_out_time ? this.formatDateTime(v.check_out_time) : 'N/A'
            ]);

            if (format === 'excel') {
                this.exportToCSV(headers, rows, 'reporte_detallado_visitas.csv');
            } else {
                this.exportToPDF(title, headers, rows);
            }
        } else {
            this.showNotification('Formato de reporte no soportado para exportación.', 'warning');
        }
    }

    // Exportar a CSV con BOM de Excel (resolviendo caracteres en español)
    exportToCSV(headers, rows, filename) {
        const csvContent = "\uFEFF" + [
            headers.join(';'),
            ...rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(';'))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    // Exportar a PDF usando vista de impresión con ventana limpia y estilos CSS dedicados
    exportToPDF(title, headers, rows) {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            this.showNotification('Por favor, permita las ventanas emergentes.', 'warning');
            return;
        }

        let html = `
            <html>
            <head>
                <title>${title}</title>
                <style>
                    body {
                        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                        color: #333;
                        margin: 40px 30px;
                        background: #fff;
                    }
                    .header {
                        border-bottom: 2px solid #1e3c72;
                        padding-bottom: 12px;
                        margin-bottom: 25px;
                        display: flex;
                        justify-content: space-between;
                        align-items: flex-end;
                    }
                    .header h1 {
                        font-size: 1.6rem;
                        color: #1e3c72;
                        margin: 0;
                    }
                    .meta {
                        font-size: 0.82rem;
                        color: #666;
                        text-align: right;
                    }
                    table {
                        width: 100%;
                        border-collapse: collapse;
                        margin-top: 15px;
                    }
                    th {
                        background-color: #1e3c72;
                        color: white;
                        font-weight: 600;
                        padding: 10px 12px;
                        text-align: left;
                        font-size: 0.88rem;
                        border: 1px solid #1e3c72;
                    }
                    td {
                        padding: 9px 12px;
                        border-bottom: 1px solid #dee2e6;
                        font-size: 0.85rem;
                        color: #495057;
                    }
                    tr:nth-child(even) td {
                        background-color: #f8f9fa;
                    }
                    .footer {
                        margin-top: 50px;
                        border-top: 1px solid #dee2e6;
                        padding-top: 15px;
                        font-size: 0.8rem;
                        text-align: center;
                        color: #868e96;
                    }
                    @media print {
                        body { margin: 20px; }
                        button { display: none; }
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <div>
                        <h1>${title}</h1>
                    </div>
                    <div class="meta">
                        <div>Fecha: ${new Date().toLocaleString()}</div>
                        <div>Total registros: ${rows.length}</div>
                    </div>
                </div>
                <table>
                    <thead>
                        <tr>
                            ${headers.map(h => `<th>${h}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                ${row.map(cell => `<td>${cell || '-'}</td>`).join('')}
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                <div class="footer">
                    Sistema de Gestión y Control de Visitantes con Integración de Ficha Única del Ciudadano
                </div>
                <script>
                    window.onload = function() {
                        window.print();
                        setTimeout(function() { window.close(); }, 500);
                    }
                </script>
            </body>
            </html>
        `;
        printWindow.document.write(html);
        printWindow.document.close();
    }

    initPaginators() {
        // Paginador de Usuarios
        this.usersPager = new Paginator({
            containerId: 'usersList',
            searchId: 'searchUsers',
            limit: 10,
            fetchFn: (limit, offset, search) => this.api.getUsers({ limit, offset, search }),
            renderFn: (data) => {
                let html = `
                    <table class="crud-table">
                        <thead>
                            <tr>
                                <th>Usuario</th>
                                <th>Nombre Completo</th>
                                <th>Email</th>
                                <th>Rol</th>
                                <th>Estado</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                `;
                data.forEach(user => {
                    const isSelf = AppState.currentUser?.id === user.id;
                    html += `
                        <tr>
                            <td><strong>${user.username}</strong></td>
                            <td>${user.full_name}</td>
                            <td>${user.email || '-'}</td>
                            <td>${user.role === 'admin' ? 'Administrador' : 'Recepcionista'}</td>
                            <td>
                                <span class="visitor-status ${user.is_active ? 'status-active' : 'status-checked-out'}">
                                    ${user.is_active ? 'Activo' : 'Inactivo'}
                                </span>
                            </td>
                            <td class="actions-cell">
                                <button class="btn btn-small" onclick="app.openUserModal(${user.id})" title="Editar"><i class="fas fa-edit"></i></button>
                                ${!isSelf ? `
                                    <button class="btn btn-small btn-danger" onclick="app.deleteUser(${user.id})" title="Eliminar"><i class="fas fa-trash-alt"></i></button>
                                ` : ''}
                            </td>
                        </tr>
                    `;
                });
                html += '</tbody></table>';
                return html;
            }
        });

        // Paginador de Empleados
        this.employeesPager = new Paginator({
            containerId: 'employeesList',
            searchId: 'searchEmployees',
            limit: 10,
            fetchFn: (limit, offset, search) => this.api.getAllEmployees({ limit, offset, search }),
            renderFn: (data) => {
                let html = `
                    <table class="crud-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Nombre Completo</th>
                                <th>Departamento</th>
                                <th>Email</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                `;
                data.forEach(emp => {
                    html += `
                        <tr>
                            <td>${emp.id}</td>
                            <td><strong>${emp.name}</strong></td>
                            <td>${emp.department || '-'}</td>
                            <td>${emp.email || '-'}</td>
                            <td class="actions-cell">
                                <button class="btn btn-small" onclick="app.openEmployeeModal(${emp.id})" title="Editar"><i class="fas fa-edit"></i></button>
                                <button class="btn btn-small btn-danger" onclick="app.deleteEmployee(${emp.id})" title="Eliminar"><i class="fas fa-trash-alt"></i></button>
                            </td>
                        </tr>
                    `;
                });
                html += '</tbody></table>';
                return html;
            }
        });

        // Paginador de Locales de Acceso
        this.accessAreasPager = new Paginator({
            containerId: 'accessAreasList',
            searchId: 'searchAccessAreas',
            limit: 10,
            fetchFn: (limit, offset, search) => this.api.getAccessAreas({ limit, offset, search }),
            renderFn: (data) => {
                let html = `
                    <table class="crud-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Nombre del Local</th>
                                <th>Tipo</th>
                                <th>Descripción</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                `;
                data.forEach(area => {
                    html += `
                        <tr>
                            <td>${area.id}</td>
                            <td><strong>${area.name}</strong></td>
                            <td><span class="badge badge-info">${area.type || 'Oficina'}</span></td>
                            <td>${area.description || '-'}</td>
                            <td class="actions-cell">
                                <button class="btn btn-small" onclick="app.openAccessAreaModal(${area.id})" title="Editar"><i class="fas fa-edit"></i></button>
                                <button class="btn btn-small btn-danger" onclick="app.deleteAccessArea(${area.id})" title="Eliminar"><i class="fas fa-trash-alt"></i></button>
                            </td>
                        </tr>
                    `;
                });
                html += '</tbody></table>';
                return html;
            }
        });

        // Paginador de Listas de Control
        this.controlListPager = new Paginator({
            containerId: 'controlListTable',
            searchId: 'searchControlList',
            limit: 10,
            fetchFn: (limit, offset, search) => this.api.getControlLists({ limit, offset, search }),
            renderFn: (data) => {
                let html = `
                    <table class="crud-table">
                        <thead>
                            <tr>
                                <th>Identificación</th>
                                <th>Tipo de Lista</th>
                                <th>Motivo / Razón</th>
                                <th>Registrado</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                `;
                data.forEach(item => {
                    const badgeClass = item.list_type === 'black' ? 'list-badge-black' : 'list-badge-white';
                    const badgeText = item.list_type === 'black' ? 'Lista Negra' : 'Lista Blanca';
                    html += `
                        <tr>
                            <td><strong>${item.identification_number}</strong></td>
                            <td><span class="${badgeClass}">${badgeText}</span></td>
                            <td>${item.reason}</td>
                            <td><small>${this.formatDateTime(item.created_at)}</small></td>
                            <td class="actions-cell">
                                <button class="btn btn-small" onclick="app.openControlListModal(${item.id})" title="Editar"><i class="fas fa-edit"></i></button>
                                <button class="btn btn-small btn-danger" onclick="app.deleteControlListEntry(${item.id})" title="Eliminar"><i class="fas fa-trash-alt"></i></button>
                            </td>
                        </tr>
                    `;
                });
                html += '</tbody></table>';
                return html;
            }
        });

        // Paginador de Visitantes Activos (en Instalaciones)
        this.activeVisitorsPager = new Paginator({
            containerId: 'currentVisitors',
            searchId: 'searchCurrentVisitors',
            limit: 10,
            fetchFn: (limit, offset, search) => this.api.getActiveVisitors({ limit, offset, search }),
            renderFn: (data) => {
                const list = Array.isArray(data) ? data : (data && data.data ? data.data : []);
                if (list.length === 0) {
                    return `
                        <div class="empty-state">
                            <i class="fas fa-users"></i>
                            <p>No hay visitantes en las instalaciones</p>
                        </div>
                    `;
                }
                const itemsHtml = list.map(visitor => `
                    <div class="visitor-item">
                        <div class="visitor-info">
                            <h4>${visitor.full_name} 
                                <span class="badge badge-primary">${visitor.visitor_code}</span>
                            </h4>
                            <p>${visitor.company || 'Sin empresa'} | Visita a: ${visitor.employee_name || 'N/A'}</p>
                            <p><small>Entrada: ${this.formatDateTime(visitor.check_in_time)}</small></p>
                        </div>
                        <div class="visitor-actions">
                            <button class="btn btn-small btn-success" onclick="app.checkOutVisitor('${visitor.visitor_code}')">
                                <i class="fas fa-door-open"></i> Salida
                            </button>
                        </div>
                    </div>
                `).join('');
                return `<div class="visitor-list">${itemsHtml}</div>`;
            }
        });

        // Paginador de Actividad Reciente (Dashboard)
        this.recentActivityPager = new Paginator({
            containerId: 'recentActivity',
            limit: 5,
            fetchFn: (limit, offset, search) => this.api.getVisitors({ limit, offset, search }),
            renderFn: (data) => {
                const list = Array.isArray(data) ? data : (data && data.data ? data.data : []);
                if (list.length === 0) {
                    return `
                        <div class="empty-state">
                            <i class="fas fa-users"></i>
                            <p>No hay actividad reciente</p>
                        </div>
                    `;
                }
                const itemsHtml = list.map(visitor => `
                    <div class="visitor-item">
                        <div class="visitor-info">
                            <h4>${visitor.full_name} 
                                <span class="badge badge-primary">${visitor.visitor_code}</span>
                            </h4>
                            <p>${visitor.company || 'Sin empresa'} | ${visitor.visit_purpose || 'Visita'}</p>
                            <p><small>${this.formatDateTime(visitor.check_in_time)}</small></p>
                        </div>
                        <div class="visitor-status ${visitor.status === 'active' ? 'status-active' : 'status-checked-out'}">
                            ${visitor.status === 'active' ? 'ACTIVO' : 'FINALIZADA'}
                        </div>
                    </div>
                `).join('');
                return `<div class="visitor-list">${itemsHtml}</div>`;
            }
        });
    }
}

// Inicializar aplicación cuando el DOM esté listo
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new VisitorManagementApp();
});

// Hacer app disponible globalmente para funciones de onclick
window.app = app;
// Agrega estos métodos al objeto window para que estén disponibles en los onclick
window.app = window.app || {};
window.app.filterDetailedTable = () => app.filterDetailedTable();
window.app.initializePagination = () => app.initializePagination();
window.app.exportReportToCSV = () => app.exportReportToCSV();
//window.app.viewVisitorDetails = (id) => app.viewVisitorDetails(id);
window.app.checkOutVisitor = (code) => app.checkOutVisitor(code);
