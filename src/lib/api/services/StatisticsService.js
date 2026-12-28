import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class StatisticsService {
    /**
     * Count bookings and contacts created today (staff only)
     * Statistics
     * @returns TodayStatistics OK
     * @throws ApiError
     */
    static getTodayStatistics() {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/statistics/today',
            errors: {
                401: `Unauthorized`,
                403: `Forbidden`,
            },
        });
    }
}
