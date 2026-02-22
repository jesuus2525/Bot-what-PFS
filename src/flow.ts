export interface UserData {
    phone: string;
    name: string;
    state: 'SALUDO' | 'REGISTRO' | 'MENU_PRINCIPAL' | 'CITAS' | 'PQRS';
    isNew: boolean;
}