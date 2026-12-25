export class EthicsRuleError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'EthicsRuleError';
    }
}
