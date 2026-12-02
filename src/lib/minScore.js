// Минимален бал, по-висок от максимално възможния по формулата, значи несъответствие
// между записа на формулата и публикувания минимум. Тогава не даваме присъда
// „над/под“ — иначе и отличникът с шестици излиза „под минималния“.
export function isMinComparable(minScore, maxBall) {
    if (!minScore) return false;
    return !(maxBall > 0 && minScore.minBall > maxBall);
}
