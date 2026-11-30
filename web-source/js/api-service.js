// Servicio API para comunicación con el backend
class ApiService {
    constructor() {
        this.baseUrl = API_CONFIG.BASE_URL;
    }

    get token() {
        return AppState.token || localStorage.getItem('auth_token');
    }

    async request(endpoint, method = 'GET', data = null) {
        const url = `${this.baseUrl}${endpoint}`;
        const options = {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': this.token ? `Bearer ${this.token}` : ''
            },
            credentials: 'include'
        };

        if (data && (method === 'POST' || method === 'PUT')) {
            options.body = JSON.stringify(data);
        }

        try {
            const response = await fetch(url, options);
            
            if (response.status === 401) {
                // Token expirado
                AppState.isLoggedIn = false;
                AppState.token = null;
                localStorage.removeItem('auth_token');
                window.location.reload();
                return null;
            }
            
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
            }
            
            return await response.json();
        } catch (error) {
            console.error('Error en la solicitud:', error);
            throw error;
        }
    }

    // Métodos para visitantes
    async getVisitors(filters = {}) {
        let endpoint = API_CONFIG.ENDPOINTS.VISITORS;
        
        if (Object.keys(filters).length > 0) {
            const params = new URLSearchParams(filters);
            endpoint += `?action=get_all&${params.toString()}`;
        } else {
            endpoint += '?action=get_all';
        }
        
        return await this.request(endpoint);
    }

    async getVisitor(CI) {  
        let endpoint = API_CONFIG.ENDPOINTS.EXTERNAL;
        endpoint += `?action=consultar_persona&identificacion=${CI}`;
        return await this.request(endpoint);
    }

    async getActiveVisitors(params = {}) {
        const queryParams = new URLSearchParams(params);
        return await this.request(`${API_CONFIG.ENDPOINTS.VISITORS}?action=get_active&${queryParams.toString()}`);
    }

    async getVisitorStats(date = null) {
        let endpoint = `${API_CONFIG.ENDPOINTS.VISITORS}?action=get_stats`;
        if (date) {
            endpoint += `&date=${date}`;
        }
        return await this.request(endpoint);
    }

    async getVisitorByCode(code) {
        return await this.request(`${API_CONFIG.ENDPOINTS.VISITORS}?action=get_by_code&code=${code}`);
    }

    async registerVisitor(visitorData) {
        return await this.request(API_CONFIG.ENDPOINTS.VISITORS, 'POST', visitorData);
    }

    async checkOutVisitor(visitorCode, notes = '', method = 'normal') {
        return await this.request(API_CONFIG.ENDPOINTS.VISITORS, 'POST', {
            action: 'checkout',
            visitor_code: visitorCode,
            notes: notes,
            method: method
        });
    }

    // Métodos para empleados (listado simple para select)
    async getEmployees() {
        return await this.request(API_CONFIG.ENDPOINTS.EMPLOYEES);
    }

    // Métodos para gestión de empleados (CRUD completo)
    async getAllEmployees(params = {}) {
        const queryParams = new URLSearchParams(params);
        return await this.request(`${API_CONFIG.ENDPOINTS.EMPLOYEES_MGMT}?action=get_all&${queryParams.toString()}`);
    }

    async createEmployee(data) {
        return await this.request(API_CONFIG.ENDPOINTS.EMPLOYEES_MGMT, 'POST', { action: 'create', ...data });
    }

    async updateEmployee(data) {
        return await this.request(API_CONFIG.ENDPOINTS.EMPLOYEES_MGMT, 'POST', { action: 'update', ...data });
    }

    async deleteEmployee(id) {
        return await this.request(API_CONFIG.ENDPOINTS.EMPLOYEES_MGMT, 'POST', { action: 'delete', id });
    }

    // Métodos para locales de acceso
    async getAccessAreas(params = {}) {
        const queryParams = new URLSearchParams(params);
        return await this.request(`${API_CONFIG.ENDPOINTS.ACCESS_AREAS}?action=get_all&${queryParams.toString()}`);
    }

    async createAccessArea(data) {
        return await this.request(API_CONFIG.ENDPOINTS.ACCESS_AREAS, 'POST', { action: 'create', ...data });
    }

    async updateAccessArea(data) {
        return await this.request(API_CONFIG.ENDPOINTS.ACCESS_AREAS, 'POST', { action: 'update', ...data });
    }

    async deleteAccessArea(id) {
        return await this.request(API_CONFIG.ENDPOINTS.ACCESS_AREAS, 'POST', { action: 'delete', id });
    }

    // Métodos para listas de control
    async getControlLists(params = {}) {
        const queryParams = new URLSearchParams(params);
        return await this.request(`${API_CONFIG.ENDPOINTS.CONTROL_LISTS}?action=get_all&${queryParams.toString()}`);
    }

    async checkControlList(ci) {
        return await this.request(`${API_CONFIG.ENDPOINTS.CONTROL_LISTS}?action=check&ci=${encodeURIComponent(ci)}`);
    }

    async createControlListEntry(data) {
        return await this.request(API_CONFIG.ENDPOINTS.CONTROL_LISTS, 'POST', { action: 'create', ...data });
    }

    async updateControlListEntry(data) {
        return await this.request(API_CONFIG.ENDPOINTS.CONTROL_LISTS, 'POST', { action: 'update', ...data });
    }

    async deleteControlListEntry(id) {
        return await this.request(API_CONFIG.ENDPOINTS.CONTROL_LISTS, 'POST', { action: 'delete', id });
    }

    // Métodos para reportes
    async generateReport(params) {
        const queryParams = new URLSearchParams(params);
        return await this.request(`${API_CONFIG.ENDPOINTS.REPORTS}?${queryParams.toString()}`);
    }

    // Métodos para configuración
    async getSettings() {
        try {
            return await this.request(`${API_CONFIG.ENDPOINTS.SETTINGS}?action=get_all`);
        } catch (error) {
            console.error('Error obteniendo configuración:', error);
            return {};
        }
    }

    async saveSettings(settings) {
        return await this.request(API_CONFIG.ENDPOINTS.SETTINGS, 'POST', {
            action: 'save',
            settings: settings
        });
    }

    // Métodos para usuarios
    async getUsers(params = {}) {
        const queryParams = new URLSearchParams(params);
        return await this.request(`${API_CONFIG.ENDPOINTS.USERS}?action=get_all&${queryParams.toString()}`);
    }

    async createUser(userData) {
        return await this.request(API_CONFIG.ENDPOINTS.USERS, 'POST', { action: 'create', ...userData });
    }

    async updateUser(userData) {
        return await this.request(API_CONFIG.ENDPOINTS.USERS, 'POST', { action: 'update', ...userData });
    }

    async deleteUser(id) {
        return await this.request(API_CONFIG.ENDPOINTS.USERS, 'POST', { action: 'delete', user_id: id });
    }
}

// Asegurarse de que ApiService esté disponible globalmente
window.ApiService = ApiService;

// Asegurarse de que ApiService esté disponible globalmente
window.ApiService = ApiService;