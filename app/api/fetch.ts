export const fetchUsers = async () => {
    try {
        const response = await fetch("/api/users")
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`)
        }
        const data = await response.json()
        return data
    } catch (error) {
        console.error("Error fetching users:", error)
        return []
    }
}

export const fetchStatuses = async () => {
    try {
        const response = await fetch("/api/statuses")
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`)
        }
        const data = await response.json()
        return data
    } catch (error) {
        console.error("Error fetching statuses:", error)
        return []
    }
}
