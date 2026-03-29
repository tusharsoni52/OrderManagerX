import api from './api';

export const auditTrailService = {
    getAuditTrail: async ({ search = '', page = 1, limit = 20 } = {}) => {
        const response = await api.get('/audit', {
            params: { search, page, limit },
        });
        return response.data;
    },

    getStats: async () => {
        const response = await api.get('/audit/stats');
        return response.data;
    },
};
