// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// Adversarial fixtures, never deployed by scripts/deploy.js.
contract TaxToken is ERC20 {
    uint256 public taxBps;
    constructor() ERC20("Tax Test", "TAX") {}
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function setTax(uint256 bps) external { taxBps = bps; }
    function _update(address from, address to, uint256 amount) internal override {
        if (from != address(0) && to != address(0) && taxBps > 0) {
            uint256 fee = amount * taxBps / 10000;
            super._update(from, address(0), fee);
            amount -= fee;
        }
        super._update(from, to, amount);
    }
}
