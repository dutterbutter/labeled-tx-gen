// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {ERC20Mock} from "./ERC20Mock.sol";

interface IFlashBorrower {
    function onFlashLoan(address token, uint256 amount, uint256 fee, bytes calldata data) external;
}

contract FlashLoanPool {
    ERC20Mock public token;
    uint256 public feeBps = 9;

    constructor(address _token) { token = ERC20Mock(_token); }

    function setFeeBps(uint256 bps) external { feeBps = bps; }

    function flash(address to, uint256 amount, bytes calldata data) external {
        uint256 balBefore = token.balanceOf(address(this));
        require(balBefore >= amount, "LIQ");
        uint256 fee = (amount * feeBps) / 10000;
        token.transfer(to, amount);
        IFlashBorrower(to).onFlashLoan(address(token), amount, fee, data);
        uint256 balAfter = token.balanceOf(address(this));
        require(balAfter >= balBefore + fee, "NOT_REPAID");
    }
}
