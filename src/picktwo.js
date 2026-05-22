function picktwo(arr, n) {
  // Edge cases
  if (!Array.isArray(arr) || arr.length === 0 || n <= 0) return [];
  if (arr.length <= n) return arr.slice();

  const targetSum = 10;
  let bestSubset = arr.slice(0, n);
  let bestDiff = Math.abs(bestSubset.reduce((a, b) => a + b, 0) - targetSum);

  // Helper function: generate combinations
  function combinations(inputArr, k) {
    const results = [];
    function backtrack(start, path) {
      if (path.length === k) {
        results.push(path);
        return;
      }
      for (let i = start; i < inputArr.length; i++) {
        backtrack(i + 1, path.concat(inputArr[i]));
      }
    }
    backtrack(0, []);
    return results;
  }

  let foundExact = false;
  const combs = combinations(arr, n);
  for (const comb of combs) {
    const sum = comb.reduce((a, b) => a + b, 0);
    const diff = Math.abs(sum - targetSum);
    if (diff === 0) {
      bestSubset = comb;
      foundExact = true;
      break;
    } else if (diff < bestDiff) {
      bestSubset = comb;
      bestDiff = diff;
    }
  }

  return bestSubset;
}

module.exports = { picktwo };