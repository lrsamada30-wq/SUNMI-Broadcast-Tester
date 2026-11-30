/**
 * Paginator — Componente genérico de paginación con soporte LIMIT/OFFSET al backend.
 *
 * Uso:
 *   const pager = new Paginator({
 *     containerId : 'usersList',       // div donde se renderiza la tabla + pager
 *     fetchFn     : (limit, offset, search) => api.getUsers({limit, offset, search}),
 *     renderFn    : (data) => '<table>...</table>',   // devuelve HTML string de la tabla
 *     limit       : 10,                // registros por página (default 10)
 *     searchId    : 'searchUsers',     // id del input de búsqueda (opcional)
 *   });
 *   pager.load();  // carga la primera página
 */
class Paginator {
    constructor({ containerId, fetchFn, renderFn, limit = 10, searchId = null }) {
        this.containerId = containerId;
        this.fetchFn     = fetchFn;
        this.renderFn    = renderFn;
        this.limit       = limit;
        this.searchId    = searchId;

        this.offset      = 0;
        this.total       = 0;
        this.search      = '';
        this._searchDebounce = null;

        // Registrar listener de búsqueda si se indicó un input
        if (this.searchId) {
            const input = document.getElementById(this.searchId);
            if (input) {
                input.addEventListener('input', () => {
                    clearTimeout(this._searchDebounce);
                    this._searchDebounce = setTimeout(() => {
                        this.search = input.value.trim();
                        this.offset = 0;
                        this.load();
                    }, 350);
                });
            }
        }
    }

    get container() {
        return document.getElementById(this.containerId);
    }

    get totalPages() {
        return Math.ceil(this.total / this.limit);
    }

    get currentPage() {
        return Math.floor(this.offset / this.limit) + 1;
    }

    async load() {
        const el = this.container;
        if (!el) return;

        el.innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Cargando...</div>`;

        try {
            const res = await this.fetchFn(this.limit, this.offset, this.search);

            // Compatibilidad: algunos endpoints devuelven array directo
            const data  = Array.isArray(res) ? res : (res?.data ?? []);
            this.total  = typeof res?.total === 'number' ? res.total : data.length;

            if (data.length === 0) {
                el.innerHTML = `<div class="empty-state"><i class="fas fa-inbox"></i><p>No se encontraron registros</p></div>`;
                return;
            }

            el.innerHTML = this.renderFn(data) + this._renderPager();
            this._bindPagerEvents();

        } catch (e) {
            el.innerHTML = `<div class="empty-state"><p>Error al cargar datos: ${e.message}</p></div>`;
        }
    }

    _renderPager() {
        if (this.total === 0) return '';

        const totalPages  = this.totalPages;
        const currentPage = this.currentPage;

        let pages = '';

        // Mostrar hasta 5 páginas alrededor de la actual
        const start = Math.max(1, currentPage - 2);
        const end   = Math.min(totalPages, currentPage + 2);

        for (let p = start; p <= end; p++) {
            pages += `<button class="pager-btn ${p === currentPage ? 'active' : ''}"
                               data-page="${p}">${p}</button>`;
        }

        const from = this.offset + 1;
        const to   = Math.min(this.offset + this.limit, this.total);

        const showControls = totalPages > 1;

        return `
        <div class="pager-bar">
            <span class="pager-info">Mostrando ${from}–${to} de ${this.total}</span>
            <div class="pager-controls" style="${showControls ? '' : 'display:none;'}">
                <button class="pager-btn pager-first" data-page="1" ${currentPage === 1 ? 'disabled' : ''}>
                    <i class="fas fa-angle-double-left"></i>
                </button>
                <button class="pager-btn pager-prev" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>
                    <i class="fas fa-angle-left"></i>
                </button>
                ${pages}
                <button class="pager-btn pager-next" data-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled' : ''}>
                    <i class="fas fa-angle-right"></i>
                </button>
                <button class="pager-btn pager-last" data-page="${totalPages}" ${currentPage === totalPages ? 'disabled' : ''}>
                    <i class="fas fa-angle-double-right"></i>
                </button>
            </div>
            <div class="pager-size">
                <label>Por página:
                    <select class="pager-limit-select form-control" style="width:auto;display:inline-block;padding:4px 8px;">
                        ${[5,10,20,50].map(n =>
                            `<option value="${n}" ${n === this.limit ? 'selected' : ''}>${n}</option>`
                        ).join('')}
                    </select>
                </label>
            </div>
        </div>`;
    }

    _bindPagerEvents() {
        const el = this.container;
        if (!el) return;

        el.querySelectorAll('.pager-btn[data-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.disabled) return;
                const page = parseInt(btn.getAttribute('data-page'));
                if (page < 1 || page > this.totalPages) return;
                this.offset = (page - 1) * this.limit;
                this.load();
            });
        });

        const limitSelect = el.querySelector('.pager-limit-select');
        if (limitSelect) {
            limitSelect.addEventListener('change', () => {
                this.limit  = parseInt(limitSelect.value);
                this.offset = 0;
                this.load();
            });
        }
    }
}
