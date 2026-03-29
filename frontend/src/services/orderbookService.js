import api from './api';

export const orderbookService = {
    getOrders: async ({ search = '', status = '', page = 1, limit = 20 } = {}) => {
        const response = await api.get('/orderbook', {
            params: { search, status, page, limit },
        });
        return response.data;
    },

    getStats: async () => {
        const response = await api.get('/orderbook/stats');
        return response.data;
    },

    updateStatus: async (orderNumber, status, trackingNumber = null) => {
        const body = { status };
        if (trackingNumber) body.tracking_number = trackingNumber;
        const response = await api.put(`/orderbook/${orderNumber}/status`, body);
        return response.data;
    },

    updateAddress: async (orderNumber, delivery_address) => {
        const response = await api.put(`/orderbook/${orderNumber}/address`, { delivery_address });
        return response.data;
    },

    exportOrders: async ({ search = '', status = '' } = {}) => {
        const response = await api.get('/orderbook/export', {
            params: { search, status },
            responseType: 'blob',
        });
        return response;
    },
};
