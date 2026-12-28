import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class UserService {
    /**
     * Reset password
     * User
     * @param requestBody
     * @returns void
     * @throws ApiError
     */
    static resetPassword(requestBody) {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/users/reset-password',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: `Bad Request`,
            },
        });
    }
    /**
     * Change password
     * User
     * @param requestBody
     * @returns void
     * @throws ApiError
     */
    static changePassword(requestBody) {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/users/change-password',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: `Bad Request`,
                404: `Not Found`,
                412: `Precondition Failed`,
                429: `Too Many Requests`,
            },
        });
    }
    /**
     * Get my signed calendar feed (iCalendar) link
     * User
     * @param id
     * @returns CalendarFeedLink OK
     * @throws ApiError
     */
    static getCalendarFeedLink(id) {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/users/{id}/calendar-feed-link',
            path: {
                'id': id,
            },
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
                404: `Not Found`,
            },
        });
    }
    /**
     * List my bookings
     * User
     * @param id
     * @param fromTime
     * @param toTime
     * @param start
     * @param num
     * @returns CollectionResponseOfMyBooking OK
     * @throws ApiError
     */
    static getMyBookings(id, fromTime, toTime, start, num) {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/users/{id}/my-bookings',
            path: {
                'id': id,
            },
            query: {
                'FromTime': fromTime,
                'ToTime': toTime,
                'Start': start,
                'Num': num,
            },
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
            },
        });
    }
    /**
     * Get a single my booking item
     * User
     * @param id
     * @param bookingId
     * @returns MyBooking OK
     * @throws ApiError
     */
    static getMyBookingById(id, bookingId) {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/users/{id}/my-bookings/{bookingId}',
            path: {
                'id': id,
                'bookingId': bookingId,
            },
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
                404: `Not Found`,
            },
        });
    }
    /**
     * List users
     * User
     * @param k
     * @param role
     * @param id
     * @param start
     * @param num
     * @returns CollectionResponseOfUser OK
     * @throws ApiError
     */
    static getUsers(k, role, id, start, num) {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/users',
            query: {
                'K': k,
                'Role': role,
                'Id': id,
                'Start': start,
                'Num': num,
            },
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
            },
        });
    }
    /**
     * Sign up for a user account
     * User
     * @param requestBody
     * @returns void
     * @throws ApiError
     */
    static addUser(requestBody) {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/users',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: `Bad Request`,
                403: `Forbidden`,
            },
        });
    }
    /**
     * Get a single user
     * User
     * @param id
     * @returns User OK
     * @throws ApiError
     */
    static getUserById(id) {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/users/{id}',
            path: {
                'id': id,
            },
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
                404: `Not Found`,
            },
        });
    }
    /**
     * Update a user
     * User
     * @param id
     * @param requestBody
     * @returns void
     * @throws ApiError
     */
    static updateUser(id, requestBody) {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/users/{id}',
            path: {
                'id': id,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
            },
        });
    }
    /**
     * Delete a user
     * User
     * @param id
     * @returns void
     * @throws ApiError
     */
    static deleteUser(id) {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/users/{id}',
            path: {
                'id': id,
            },
            errors: {
                401: `Unauthorized`,
                403: `Forbidden`,
                409: `Conflict`,
            },
        });
    }
    /**
     * Change a user's role (admin only)
     * User
     * @param id
     * @param requestBody
     * @returns void
     * @throws ApiError
     */
    static changeUserRole(id, requestBody) {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/users/{id}/role',
            path: {
                'id': id,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: `Bad Request`,
                401: `Unauthorized`,
                403: `Forbidden`,
                404: `Not Found`,
                409: `Conflict`,
                412: `Precondition Failed`,
            },
        });
    }
}
