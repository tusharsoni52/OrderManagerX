import api from './api';

export const inventorySummaryService = {
    getSummary: async () => {
        const response = await api.get('/orderbook/summary');
        return response.data;
    },
};
